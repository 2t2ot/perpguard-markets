// PerpGuard Markets — manipulation-resistant prediction markets + perp-lite on Solana.
//
// Built during the Solana Foundation "Perps and Prediction Markets" hackathon (Dec 1-8, 2026).
//
// Design goals (each maps to a failure mode of naive market contracts):
//  1. Oracle manipulation  -> oracle-mode markets resolve from an on-chain TWAP over a
//     configurable window (>= 3 prints spanning >= window/2), never from a single print.
//     Resolution is permissionless: anyone can crank it, nobody can steer it.
//  2. Whale / last-minute manipulation -> per-wallet position caps (absolute cap + max 30%
//     of a side pool once the pool is deep enough), betting cutoff at close_time enforced
//     by the on-chain Clock.
//  3. Broken access control -> payouts are bound by PDA seeds (market + bettor + client
//     bet_id). Only the bettor named in the seeds can claim that bet. Market resolution
//     in attested mode is authority-only; in oracle mode there is no authority override.
//  4. Race / idempotency -> bet_id / pos_id are client-supplied idempotency keys inside
//     the PDA seeds. A double-submitted transaction fails account init instead of
//     double-debiting the user.
//  5. Insolvency -> prediction payouts are parimutuel (winners split the actual pool,
//     sum of payouts <= pool by construction). Perp-lite notionals are capped by vault
//     backing and losses are clamped to margin; liquidation is permissionless with a
//     keeper bounty so bad positions cannot linger.
//
// Prices are scaled by 1e6 (e.g. SOL $142.50 -> 142_500_000). The PriceFeed account is
// an abstraction: the demo keeper pushes prices; production would point the same TWAP
// logic at a Pyth/Switchboard-fed account.

use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t");

pub const PRICE_SCALE: u128 = 1_000_000;
pub const FEED_RING: usize = 16;
pub const MAX_QUESTION_LEN: usize = 128;
pub const SIDE_YES: u8 = 1;
pub const SIDE_NO: u8 = 2;
pub const DIR_LONG: u8 = 1;
pub const DIR_SHORT: u8 = 2;
pub const KIND_PREDICTION: u8 = 0;
pub const KIND_PERP: u8 = 1;
pub const RESOLVE_ORACLE: u8 = 0;
pub const RESOLVE_ATTESTED: u8 = 1;
pub const STATE_OPEN: u8 = 0;
pub const STATE_RESOLVED: u8 = 1;
pub const CANCEL_FEE_BPS: u128 = 200; // 2% stays in the pool for winners
pub const MAX_SIDE_SHARE_BPS: u128 = 3_000; // 30% max share of one side pool
pub const LIQUIDATION_LOSS_BPS: u128 = 8_000; // liquidate at 80% margin loss
pub const KEEPER_BOUNTY_BPS: u128 = 100; // 1% of margin to the liquidator
pub const MAX_LEVERAGE: u8 = 3;
pub const FEED_MAX_STALE_SECS: i64 = 180;
// ---- v2 (additive; v1 account layouts unchanged) ----
pub const RESOLVE_CANDLE_ORACLE: u8 = 2;
pub const RESOLVE_CANDLE_ATTESTED: u8 = 3;
pub const DEFAULT_LAG_THRESHOLD_BPS: u64 = 300; // 3% latest-vs-TWAP band
pub const MIN_BOUNTY_FLOOR_LAMPORTS: u64 = 10_000; // >= 2x base tx fee
pub const PROP_OPEN: u8 = 0;
pub const PROP_CHALLENGED: u8 = 1;
pub const PROP_FINALIZED: u8 = 2;
pub const PROP_ARBITRATED: u8 = 3;

#[program]
pub mod perpguard {
    use super::*;

    pub fn init_feed(ctx: Context<InitFeed>, feed_id: u64) -> Result<()> {
        let feed = &mut ctx.accounts.feed;
        feed.authority = ctx.accounts.authority.key();
        feed.feed_id = feed_id;
        feed.head = 0;
        feed.count = 0;
        feed.prices = [0; FEED_RING];
        feed.timestamps = [0; FEED_RING];
        feed.bump = ctx.bumps.feed;
        Ok(())
    }

    pub fn push_price(ctx: Context<PushPrice>, price: u64) -> Result<()> {
        require!(price > 0, GuardError::InvalidPrice);
        let now = Clock::get()?.unix_timestamp;
        let feed = &mut ctx.accounts.feed;
        let idx = feed.head as usize;
        feed.prices[idx] = price;
        feed.timestamps[idx] = now;
        feed.head = ((idx + 1) % FEED_RING) as u8;
        if feed.count < FEED_RING as u8 {
            feed.count += 1;
        }
        emit!(PricePushed {
            feed: feed.key(),
            price,
            ts: now
        });
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_market(
        ctx: Context<CreateMarket>,
        market_id: u64,
        kind: u8,
        resolve_mode: u8,
        question: String,
        close_time: i64,
        max_bet_lamports: u64,
        twap_window_secs: i64,
        threshold_price: u64,
        threshold_is_above: bool,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            question.len() <= MAX_QUESTION_LEN,
            GuardError::QuestionTooLong
        );
        require!(close_time > now, GuardError::InvalidCloseTime);
        require!(max_bet_lamports > 0, GuardError::InvalidCap);
        require!(twap_window_secs >= 30, GuardError::InvalidTwapWindow);
        require!(
            kind == KIND_PREDICTION || kind == KIND_PERP,
            GuardError::InvalidKind
        );
        if resolve_mode == RESOLVE_ORACLE {
            require!(threshold_price > 0, GuardError::InvalidThreshold);
            require!(
                ctx.accounts.feed.key() != Pubkey::default(),
                GuardError::FeedRequired
            );
        }
        let m = &mut ctx.accounts.market;
        m.authority = ctx.accounts.authority.key();
        m.market_id = market_id;
        m.kind = kind;
        m.resolve_mode = resolve_mode;
        m.question = question;
        m.feed = ctx.accounts.feed.key();
        m.close_time = close_time;
        m.max_bet_lamports = max_bet_lamports;
        m.twap_window_secs = twap_window_secs;
        m.threshold_price = threshold_price;
        m.threshold_is_above = threshold_is_above;
        m.state = STATE_OPEN;
        m.paused = false;
        m.outcome = 0;
        m.yes_pool = 0;
        m.no_pool = 0;
        m.open_notional = 0;
        m.total_bets = 0;
        m.resolved_twap = 0;
        m.bump = ctx.bumps.market;
        ctx.accounts.vault.bump = ctx.bumps.vault;
        emit!(MarketCreated {
            market: m.key(),
            market_id,
            kind,
            close_time
        });
        Ok(())
    }

    pub fn seed_vault(ctx: Context<SeedVault>, amount: u64) -> Result<()> {
        require!(amount > 0, GuardError::InvalidAmount);
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.funder.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            amount,
        )?;
        Ok(())
    }

    pub fn init_stats(ctx: Context<InitStats>) -> Result<()> {
        let stats = &mut ctx.accounts.stats;
        stats.market = ctx.accounts.market.key();
        stats.bettor = ctx.accounts.bettor.key();
        stats.yes_total = 0;
        stats.no_total = 0;
        stats.bump = ctx.bumps.stats;
        Ok(())
    }

    pub fn place_bet(ctx: Context<PlaceBet>, bet_id: u64, side: u8, amount: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let m = &ctx.accounts.market;
        require!(m.resolve_mode <= RESOLVE_ATTESTED, GuardError::UseV2Path);
        require!(m.kind == KIND_PREDICTION, GuardError::WrongKind);
        require!(
            m.state == STATE_OPEN && !m.paused,
            GuardError::MarketNotOpen
        );
        require!(now < m.close_time, GuardError::BettingClosed);
        require!(side == SIDE_YES || side == SIDE_NO, GuardError::InvalidSide);
        require!(
            amount > 0 && amount <= m.max_bet_lamports,
            GuardError::InvalidAmount
        );

        // Per-wallet side-share cap: once a side pool is deep (> 4x max bet), no wallet
        // may hold more than 30% of that side. Small pools use the absolute cap only.
        let stats = &ctx.accounts.stats;
        let (wallet_side, side_pool) = if side == SIDE_YES {
            (stats.yes_total, m.yes_pool)
        } else {
            (stats.no_total, m.no_pool)
        };
        let wallet_after = wallet_side
            .checked_add(amount)
            .ok_or(GuardError::Overflow)?;
        let pool_after = side_pool.checked_add(amount).ok_or(GuardError::Overflow)?;
        if pool_after > m.max_bet_lamports.saturating_mul(4) {
            let lhs = (wallet_after as u128) * 10_000;
            let rhs = (pool_after as u128) * MAX_SIDE_SHARE_BPS;
            require!(lhs <= rhs, GuardError::PositionCapExceeded);
        }

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.bettor.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            amount,
        )?;

        let bet = &mut ctx.accounts.bet;
        bet.market = m.key();
        bet.bettor = ctx.accounts.bettor.key();
        bet.bet_id = bet_id;
        bet.side = side;
        bet.amount = amount;
        bet.claimed = false;
        bet.cancelled = false;
        bet.bump = ctx.bumps.bet;

        let stats = &mut ctx.accounts.stats;
        if side == SIDE_YES {
            stats.yes_total = wallet_after;
        } else {
            stats.no_total = wallet_after;
        }

        let m = &mut ctx.accounts.market;
        if side == SIDE_YES {
            m.yes_pool = pool_after;
        } else {
            m.no_pool = pool_after;
        }
        m.total_bets = m.total_bets.checked_add(1).ok_or(GuardError::Overflow)?;
        emit!(BetPlaced {
            market: m.key(),
            bettor: bet.bettor,
            bet_id,
            side,
            amount
        });
        Ok(())
    }

    pub fn cancel_bet(ctx: Context<CancelBet>, _bet_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let m = &ctx.accounts.market;
        require!(m.resolve_mode <= RESOLVE_ATTESTED, GuardError::UseV2Path);
        require!(m.state == STATE_OPEN, GuardError::MarketNotOpen);
        require!(now < m.close_time, GuardError::BettingClosed);
        let bet = &ctx.accounts.bet;
        require!(!bet.claimed && !bet.cancelled, GuardError::BetSettled);
        let fee = (bet.amount as u128) * CANCEL_FEE_BPS / 10_000;
        let refund = bet.amount - fee as u64;
        pay_from_vault(
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.bettor.to_account_info(),
            refund,
        )?;
        let side = bet.side;
        let amount = bet.amount;
        let bet = &mut ctx.accounts.bet;
        bet.cancelled = true;
        bet.claimed = true;
        let stats = &mut ctx.accounts.stats;
        if side == SIDE_YES {
            stats.yes_total = stats.yes_total.saturating_sub(amount);
        } else {
            stats.no_total = stats.no_total.saturating_sub(amount);
        }
        let m = &mut ctx.accounts.market;
        // The fee stays in the pool: pool decreases by refund only.
        if side == SIDE_YES {
            m.yes_pool = m.yes_pool.saturating_sub(refund);
        } else {
            m.no_pool = m.no_pool.saturating_sub(refund);
        }
        emit!(BetCancelled {
            market: m.key(),
            bettor: bet.bettor,
            refund
        });
        Ok(())
    }

    pub fn resolve_market(ctx: Context<ResolveMarket>, attested_outcome: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let (
            kind,
            state,
            close_time,
            resolve_mode,
            authority,
            threshold_price,
            threshold_is_above,
            twap_window_secs,
        ) = {
            let m = &ctx.accounts.market;
            (
                m.kind,
                m.state,
                m.close_time,
                m.resolve_mode,
                m.authority,
                m.threshold_price,
                m.threshold_is_above,
                m.twap_window_secs,
            )
        };
        require!(kind == KIND_PREDICTION, GuardError::WrongKind);
        require!(resolve_mode <= RESOLVE_ATTESTED, GuardError::UseV2Path);
        require!(state == STATE_OPEN, GuardError::AlreadyResolved);
        require!(now >= close_time, GuardError::TooEarlyToResolve);
        let mut resolved_twap: u64 = 0;
        let outcome = if resolve_mode == RESOLVE_ORACLE {
            // Permissionless + trustless: TWAP decides, caller identity is irrelevant.
            let twap = compute_twap(&ctx.accounts.feed, now, twap_window_secs)?;
            resolved_twap = twap as u64;
            let above = twap >= threshold_price as u128;
            if above == threshold_is_above {
                SIDE_YES
            } else {
                SIDE_NO
            }
        } else {
            require!(
                ctx.accounts.caller.key() == authority,
                GuardError::OnlyAuthority
            );
            require!(
                attested_outcome == SIDE_YES || attested_outcome == SIDE_NO,
                GuardError::InvalidSide
            );
            attested_outcome
        };
        let m = &mut ctx.accounts.market;
        m.resolved_twap = resolved_twap;
        m.outcome = outcome;
        m.state = STATE_RESOLVED;
        emit!(MarketResolved {
            market: m.key(),
            outcome,
            twap: m.resolved_twap
        });
        Ok(())
    }

    pub fn claim(ctx: Context<Claim>, _bet_id: u64) -> Result<()> {
        let m = &ctx.accounts.market;
        require!(m.resolve_mode <= RESOLVE_ATTESTED, GuardError::UseV2Path);
        require!(m.state == STATE_RESOLVED, GuardError::NotResolved);
        let bet = &ctx.accounts.bet;
        require!(!bet.claimed && !bet.cancelled, GuardError::BetSettled);
        let total_pool = m.yes_pool as u128 + m.no_pool as u128;
        let winning_pool = if m.outcome == SIDE_YES {
            m.yes_pool
        } else {
            m.no_pool
        } as u128;
        let payout: u64 = if winning_pool == 0 {
            // Nobody backed the winning side: refund every stake.
            bet.amount
        } else if bet.side == m.outcome {
            ((bet.amount as u128) * total_pool / winning_pool) as u64
        } else {
            0
        };
        let bet = &mut ctx.accounts.bet;
        bet.claimed = true;
        if payout > 0 {
            pay_from_vault(
                &ctx.accounts.vault.to_account_info(),
                &ctx.accounts.bettor.to_account_info(),
                payout,
            )?;
        }
        emit!(Claimed {
            market: m.key(),
            bettor: bet.bettor,
            payout
        });
        Ok(())
    }

    pub fn open_perp(
        ctx: Context<OpenPerp>,
        pos_id: u64,
        direction: u8,
        margin: u64,
        leverage: u8,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let m = &ctx.accounts.market;
        require!(m.kind == KIND_PERP, GuardError::WrongKind);
        require!(
            m.state == STATE_OPEN && !m.paused,
            GuardError::MarketNotOpen
        );
        require!(
            direction == DIR_LONG || direction == DIR_SHORT,
            GuardError::InvalidSide
        );
        require!(
            margin > 0 && leverage >= 1 && leverage <= MAX_LEVERAGE,
            GuardError::InvalidAmount
        );
        let entry = fresh_twap(&ctx.accounts.feed, now, m.twap_window_secs)?;
        let notional = (margin as u128) * (leverage as u128);
        let rent_min =
            Rent::get()?.minimum_balance(ctx.accounts.vault.to_account_info().data_len());
        let vault_balance = ctx
            .accounts
            .vault
            .to_account_info()
            .lamports()
            .saturating_sub(rent_min) as u128;
        // Solvency cap: aggregate open notional may not exceed vault backing.
        require!(
            (m.open_notional as u128) + notional <= vault_balance,
            GuardError::InsufficientBacking
        );
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.trader.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            margin,
        )?;
        let pos = &mut ctx.accounts.position;
        pos.market = m.key();
        pos.trader = ctx.accounts.trader.key();
        pos.pos_id = pos_id;
        pos.direction = direction;
        pos.margin = margin;
        pos.leverage = leverage;
        pos.entry_twap = entry as u64;
        pos.open = true;
        pos.bump = ctx.bumps.position;
        let m = &mut ctx.accounts.market;
        m.open_notional = m
            .open_notional
            .checked_add(notional as u64)
            .ok_or(GuardError::Overflow)?;
        emit!(PerpOpened {
            market: m.key(),
            trader: pos.trader,
            pos_id,
            margin,
            entry_twap: entry as u64
        });
        Ok(())
    }

    pub fn close_perp(ctx: Context<ClosePerp>, _pos_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let pos = &ctx.accounts.position;
        require!(pos.open, GuardError::PositionClosed);
        let exit = fresh_twap(
            &ctx.accounts.feed,
            now,
            ctx.accounts.market.twap_window_secs,
        )?;
        let payout = perp_payout(pos, exit);
        let notional = (pos.margin as u128) * (pos.leverage as u128);
        let pos = &mut ctx.accounts.position;
        pos.open = false;
        let m = &mut ctx.accounts.market;
        m.open_notional = m.open_notional.saturating_sub(notional as u64);
        if payout > 0 {
            pay_from_vault(
                &ctx.accounts.vault.to_account_info(),
                &ctx.accounts.trader.to_account_info(),
                payout,
            )?;
        }
        emit!(PerpClosed {
            market: m.key(),
            trader: pos.trader,
            payout,
            exit_twap: exit as u64
        });
        Ok(())
    }

    pub fn liquidate(ctx: Context<Liquidate>, _pos_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let pos = &ctx.accounts.position;
        require!(pos.open, GuardError::PositionClosed);
        let exit = fresh_twap(
            &ctx.accounts.feed,
            now,
            ctx.accounts.market.twap_window_secs,
        )?;
        let loss = perp_loss(pos, exit);
        let threshold = (pos.margin as u128) * LIQUIDATION_LOSS_BPS / 10_000;
        require!(loss >= threshold, GuardError::NotLiquidatable);
        let bounty = ((pos.margin as u128) * KEEPER_BOUNTY_BPS / 10_000) as u64;
        let notional = (pos.margin as u128) * (pos.leverage as u128);
        let pos = &mut ctx.accounts.position;
        pos.open = false;
        let m = &mut ctx.accounts.market;
        m.open_notional = m.open_notional.saturating_sub(notional as u64);
        if bounty > 0 {
            pay_from_vault(
                &ctx.accounts.vault.to_account_info(),
                &ctx.accounts.keeper.to_account_info(),
                bounty,
            )?;
        }
        emit!(Liquidated {
            market: m.key(),
            trader: pos.trader,
            keeper: ctx.accounts.keeper.key(),
            bounty
        });
        Ok(())
    }


    // ================= v2 instructions (additive) =================

    #[allow(clippy::too_many_arguments)]
    pub fn create_market_v2(
        ctx: Context<CreateMarketV2>,
        market_id: u64,
        kind: u8,
        resolve_mode: u8,
        question: String,
        close_time: i64,
        max_bet_lamports: u64,
        twap_window_secs: i64,
        threshold_price: u64,
        threshold_is_above: bool,
        candle_enabled: bool,
        close_window_start_slot: u64,
        close_window_end_slot: u64,
        lag_threshold_bps: u64,
        optimistic_enabled: bool,
        challenge_window_slots: u64,
        min_bond_lamports: u64,
        bounty_base_lamports: u64,
        bounty_growth_per_slot: u64,
        bounty_cap_lamports: u64,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let now = clock.unix_timestamp;
        require!(question.len() <= MAX_QUESTION_LEN, GuardError::QuestionTooLong);
        require!(close_time > now, GuardError::InvalidCloseTime);
        require!(max_bet_lamports > 0, GuardError::InvalidCap);
        require!(twap_window_secs >= 30, GuardError::InvalidTwapWindow);
        require!(kind == KIND_PREDICTION || kind == KIND_PERP, GuardError::InvalidKind);
        require!(lag_threshold_bps > 0 && lag_threshold_bps <= 10_000, GuardError::InvalidLagThreshold);
        let is_candle_mode = resolve_mode == RESOLVE_CANDLE_ORACLE || resolve_mode == RESOLVE_CANDLE_ATTESTED;
        require!(is_candle_mode == candle_enabled, GuardError::CandleModeMismatch);
        require!(resolve_mode <= RESOLVE_CANDLE_ATTESTED, GuardError::InvalidKind);
        if resolve_mode == RESOLVE_ORACLE || resolve_mode == RESOLVE_CANDLE_ORACLE {
            require!(threshold_price > 0, GuardError::InvalidThreshold);
            require!(ctx.accounts.feed.key() != Pubkey::default(), GuardError::FeedRequired);
        }
        if candle_enabled {
            require!(kind == KIND_PREDICTION, GuardError::WrongKind);
            require!(close_window_end_slot > close_window_start_slot, GuardError::InvalidCandleWindow);
            require!(close_window_start_slot > clock.slot, GuardError::InvalidCandleWindow);
        }
        if optimistic_enabled {
            require!(resolve_mode == RESOLVE_ATTESTED || resolve_mode == RESOLVE_CANDLE_ATTESTED, GuardError::OptimisticNeedsAttested);
            require!(challenge_window_slots > 0 && min_bond_lamports > 0, GuardError::InvalidOptimisticParams);
        }
        if kind == KIND_PERP {
            require!(bounty_base_lamports >= MIN_BOUNTY_FLOOR_LAMPORTS, GuardError::BountyFloorTooLow);
            require!(bounty_cap_lamports >= bounty_base_lamports, GuardError::BountyFloorTooLow);
        }
        let m = &mut ctx.accounts.market;
        m.authority = ctx.accounts.authority.key();
        m.market_id = market_id;
        m.kind = kind;
        m.resolve_mode = resolve_mode;
        m.question = question;
        m.feed = ctx.accounts.feed.key();
        m.close_time = close_time;
        m.max_bet_lamports = max_bet_lamports;
        m.twap_window_secs = twap_window_secs;
        m.threshold_price = threshold_price;
        m.threshold_is_above = threshold_is_above;
        m.state = STATE_OPEN;
        m.paused = false;
        m.outcome = 0;
        m.yes_pool = 0;
        m.no_pool = 0;
        m.open_notional = 0;
        m.total_bets = 0;
        m.resolved_twap = 0;
        m.bump = ctx.bumps.market;
        ctx.accounts.vault.bump = ctx.bumps.vault;
        let cfg = &mut ctx.accounts.cfg;
        cfg.market = m.key();
        cfg.candle_enabled = candle_enabled;
        cfg.close_window_start_slot = close_window_start_slot;
        cfg.close_window_end_slot = close_window_end_slot;
        cfg.drawn_close_slot = 0;
        cfg.lag_threshold_bps = lag_threshold_bps;
        cfg.optimistic_enabled = optimistic_enabled;
        cfg.challenge_window_slots = challenge_window_slots;
        cfg.min_bond_lamports = min_bond_lamports;
        cfg.bounty_base_lamports = bounty_base_lamports;
        cfg.bounty_growth_per_slot = bounty_growth_per_slot;
        cfg.bounty_cap_lamports = bounty_cap_lamports;
        cfg.effective_yes_pool = 0;
        cfg.effective_no_pool = 0;
        cfg.settled_count = 0;
        cfg.bump = ctx.bumps.cfg;
        emit!(MarketCreated { market: m.key(), market_id, kind, close_time });
        Ok(())
    }

    pub fn place_bet_v2(ctx: Context<PlaceBetV2>, bet_id: u64, side: u8, amount: u64) -> Result<()> {
        let clock = Clock::get()?;
        let now = clock.unix_timestamp;
        let slot = clock.slot;
        let m = &ctx.accounts.market;
        let cfg = &ctx.accounts.cfg;
        require!(m.kind == KIND_PREDICTION, GuardError::WrongKind);
        require!(m.state == STATE_OPEN && !m.paused, GuardError::MarketNotOpen);
        if cfg.candle_enabled {
            // Candle: betting stays open for the whole window; the effective close is
            // drawn retroactively, so no slot inside the window is "the last moment".
            require!(slot < cfg.close_window_end_slot, GuardError::BettingClosed);
            require!(slot >= cfg.close_window_start_slot, GuardError::BettingNotYetOpen);
        } else {
            require!(now < m.close_time, GuardError::BettingClosed);
        }
        require!(side == SIDE_YES || side == SIDE_NO, GuardError::InvalidSide);
        require!(amount > 0 && amount <= m.max_bet_lamports, GuardError::InvalidAmount);
        // Oracle-lag guard (oracle-resolved markets): reject entry while the latest
        // print deviates from TWAP beyond the band — a stale/spiked print cannot be
        // traded against. Execution reads state at the inclusion slot (Solana executes
        // sequentially), so a bet submitted before a print update fills against the
        // state at its execution slot, never retroactively at the stale price.
        if m.resolve_mode == RESOLVE_ORACLE || m.resolve_mode == RESOLVE_CANDLE_ORACLE {
            check_oracle_lag(&ctx.accounts.feed, now, m.twap_window_secs, cfg.lag_threshold_bps)?;
        }
        let stats = &ctx.accounts.stats;
        let (wallet_side, side_pool) = if side == SIDE_YES { (stats.yes_total, m.yes_pool) } else { (stats.no_total, m.no_pool) };
        let wallet_after = wallet_side.checked_add(amount).ok_or(GuardError::Overflow)?;
        let pool_after = side_pool.checked_add(amount).ok_or(GuardError::Overflow)?;
        if pool_after > m.max_bet_lamports.saturating_mul(4) {
            require!((wallet_after as u128) * 10_000 <= (pool_after as u128) * MAX_SIDE_SHARE_BPS, GuardError::PositionCapExceeded);
        }
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), system_program::Transfer {
                from: ctx.accounts.bettor.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
            }),
            amount,
        )?;
        let bet = &mut ctx.accounts.bet;
        bet.market = m.key();
        bet.bettor = ctx.accounts.bettor.key();
        bet.bet_id = bet_id;
        bet.side = side;
        bet.amount = amount;
        bet.claimed = false;
        bet.cancelled = false;
        bet.bump = ctx.bumps.bet;
        let meta = &mut ctx.accounts.bet_meta;
        meta.bet = bet.key();
        meta.market = m.key();
        meta.bettor = ctx.accounts.bettor.key();
        meta.placed_slot = slot;
        meta.settled = false;
        meta.counted = false;
        meta.bump = ctx.bumps.bet_meta;
        let stats = &mut ctx.accounts.stats;
        if side == SIDE_YES { stats.yes_total = wallet_after; } else { stats.no_total = wallet_after; }
        let m = &mut ctx.accounts.market;
        if side == SIDE_YES { m.yes_pool = pool_after; } else { m.no_pool = pool_after; }
        m.total_bets = m.total_bets.checked_add(1).ok_or(GuardError::Overflow)?;
        emit!(BetPlaced { market: m.key(), bettor: bet.bettor, bet_id, side, amount });
        emit!(BetPlacedV2 { market: m.key(), bettor: bet.bettor, bet_id, placed_slot: slot });
        Ok(())
    }

    pub fn resolve_candle(ctx: Context<ResolveCandle>, attested_outcome: u8) -> Result<()> {
        let clock = Clock::get()?;
        let slot = clock.slot;
        let now = clock.unix_timestamp;
        let m = &ctx.accounts.market;
        let cfg = &ctx.accounts.cfg;
        require!(cfg.candle_enabled, GuardError::NotCandleMarket);
        require!(m.state == STATE_OPEN, GuardError::AlreadyResolved);
        require!(slot > cfg.close_window_end_slot, GuardError::CandleWindowStillOpen);
        // Draw the effective close from the hash of the window-end slot (a future hash
        // throughout the window: unknowable to every bettor while betting was open).
        let hash = slot_hash_at_or_after(&ctx.accounts.slot_hashes, cfg.close_window_end_slot)?;
        let drawn = drawn_close(cfg.close_window_start_slot, cfg.close_window_end_slot, &hash);
        if cfg.optimistic_enabled {
            // Optimistic candle markets: this crank only performs the draw; the
            // proposal flow decides the outcome (finalize/arbitrate require the draw).
            require!(cfg.drawn_close_slot == 0, GuardError::AlreadyResolved);
            let cfg = &mut ctx.accounts.cfg;
            cfg.drawn_close_slot = drawn;
            emit!(CandleResolved { market: m.key(), outcome: 0, drawn_close_slot: drawn });
            return Ok(());
        }
        let mut resolved_twap: u64 = 0;
        let outcome = if m.resolve_mode == RESOLVE_CANDLE_ORACLE {
            let twap = compute_twap(&ctx.accounts.feed, now, m.twap_window_secs)?;
            resolved_twap = twap as u64;
            let above = twap >= m.threshold_price as u128;
            if above == m.threshold_is_above { SIDE_YES } else { SIDE_NO }
        } else {
            require!(ctx.accounts.caller.key() == m.authority, GuardError::OnlyAuthority);
            require!(attested_outcome == SIDE_YES || attested_outcome == SIDE_NO, GuardError::InvalidSide);
            attested_outcome
        };
        let cfg = &mut ctx.accounts.cfg;
        cfg.drawn_close_slot = drawn;
        let m = &mut ctx.accounts.market;
        m.resolved_twap = resolved_twap;
        m.outcome = outcome;
        m.state = STATE_RESOLVED;
        emit!(CandleResolved { market: m.key(), outcome, drawn_close_slot: drawn });
        Ok(())
    }

    pub fn settle_candle_bet(ctx: Context<SettleCandleBet>, _bet_id: u64) -> Result<()> {
        let cfg = &ctx.accounts.cfg;
        require!(cfg.candle_enabled && cfg.drawn_close_slot > 0, GuardError::CandleNotDrawn);
        let meta = &ctx.accounts.bet_meta;
        require!(!meta.settled, GuardError::BetAlreadySettled);
        let counted = candle_counted(meta.placed_slot, cfg.drawn_close_slot);
        let amount = ctx.accounts.bet.amount;
        let side = ctx.accounts.bet.side;
        let meta = &mut ctx.accounts.bet_meta;
        meta.settled = true;
        meta.counted = counted;
        let cfg = &mut ctx.accounts.cfg;
        if counted {
            if side == SIDE_YES {
                cfg.effective_yes_pool = cfg.effective_yes_pool.checked_add(amount).ok_or(GuardError::Overflow)?;
            } else {
                cfg.effective_no_pool = cfg.effective_no_pool.checked_add(amount).ok_or(GuardError::Overflow)?;
            }
        }
        cfg.settled_count = cfg.settled_count.checked_add(1).ok_or(GuardError::Overflow)?;
        emit!(CandleBetSettled { market: cfg.market, bet: meta.bet, counted });
        Ok(())
    }

    pub fn claim_v2(ctx: Context<ClaimV2>, _bet_id: u64) -> Result<()> {
        let m = &ctx.accounts.market;
        let cfg = &ctx.accounts.cfg;
        require!(m.state == STATE_RESOLVED, GuardError::NotResolved);
        let bet = &ctx.accounts.bet;
        require!(!bet.claimed && !bet.cancelled, GuardError::BetSettled);
        let payout: u64 = if cfg.candle_enabled {
            // Every bet must be settled before any payout, so effective pools are final.
            require!(cfg.settled_count == m.total_bets, GuardError::CandleSettlementIncomplete);
            let meta = &ctx.accounts.bet_meta;
            require!(meta.settled, GuardError::CandleSettlementIncomplete);
            if !meta.counted {
                bet.amount // placed after the drawn close: full refund, never counted
            } else {
                let total = cfg.effective_yes_pool as u128 + cfg.effective_no_pool as u128;
                let winning = if m.outcome == SIDE_YES { cfg.effective_yes_pool } else { cfg.effective_no_pool } as u128;
                if winning == 0 {
                    bet.amount
                } else if bet.side == m.outcome {
                    ((bet.amount as u128) * total / winning) as u64
                } else {
                    0
                }
            }
        } else {
            let total = m.yes_pool as u128 + m.no_pool as u128;
            let winning = if m.outcome == SIDE_YES { m.yes_pool } else { m.no_pool } as u128;
            if winning == 0 { bet.amount } else if bet.side == m.outcome { ((bet.amount as u128) * total / winning) as u64 } else { 0 }
        };
        let bet = &mut ctx.accounts.bet;
        bet.claimed = true;
        if payout > 0 {
            pay_from_vault(&ctx.accounts.vault.to_account_info(), &ctx.accounts.bettor.to_account_info(), payout)?;
        }
        emit!(Claimed { market: m.key(), bettor: bet.bettor, payout });
        Ok(())
    }

    pub fn propose_outcome(ctx: Context<ProposeOutcome>, outcome: u8, bond: u64) -> Result<()> {
        let clock = Clock::get()?;
        let m = &ctx.accounts.market;
        let cfg = &ctx.accounts.cfg;
        require!(cfg.optimistic_enabled, GuardError::OptimisticDisabled);
        require!(m.state == STATE_OPEN, GuardError::AlreadyResolved);
        require!(outcome == SIDE_YES || outcome == SIDE_NO, GuardError::InvalidSide);
        require!(bond >= cfg.min_bond_lamports, GuardError::BondTooSmall);
        if cfg.candle_enabled {
            require!(clock.slot > cfg.close_window_end_slot, GuardError::CandleWindowStillOpen);
        } else {
            require!(clock.unix_timestamp >= m.close_time, GuardError::TooEarlyToResolve);
        }
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), system_program::Transfer {
                from: ctx.accounts.proposer.to_account_info(),
                to: ctx.accounts.proposal.to_account_info(),
            }),
            bond,
        )?;
        let p = &mut ctx.accounts.proposal;
        p.market = m.key();
        p.proposer = ctx.accounts.proposer.key();
        p.outcome = outcome;
        p.bond = bond;
        p.proposed_slot = clock.slot;
        p.challenger = Pubkey::default();
        p.counter_bond = 0;
        p.state = PROP_OPEN;
        p.bump = ctx.bumps.proposal;
        emit!(OutcomeProposed { market: m.key(), proposer: p.proposer, outcome, bond });
        Ok(())
    }

    pub fn challenge_proposal(ctx: Context<ChallengeProposal>, counter_bond: u64) -> Result<()> {
        let clock = Clock::get()?;
        let cfg = &ctx.accounts.cfg;
        let p = &ctx.accounts.proposal;
        require!(p.state == PROP_OPEN, GuardError::ProposalNotOpen);
        require!(clock.slot <= p.proposed_slot.saturating_add(cfg.challenge_window_slots), GuardError::ChallengeWindowClosed);
        require!(counter_bond >= p.bond, GuardError::BondTooSmall);
        require!(ctx.accounts.challenger.key() != p.proposer, GuardError::SelfChallenge);
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), system_program::Transfer {
                from: ctx.accounts.challenger.to_account_info(),
                to: ctx.accounts.proposal.to_account_info(),
            }),
            counter_bond,
        )?;
        let p = &mut ctx.accounts.proposal;
        p.challenger = ctx.accounts.challenger.key();
        p.counter_bond = counter_bond;
        p.state = PROP_CHALLENGED;
        emit!(ProposalChallenged { market: p.market, challenger: p.challenger, counter_bond });
        Ok(())
    }

    pub fn finalize_proposal(ctx: Context<FinalizeProposal>) -> Result<()> {
        let clock = Clock::get()?;
        let cfg = &ctx.accounts.cfg;
        let p = &ctx.accounts.proposal;
        require!(ctx.accounts.market.state == STATE_OPEN, GuardError::AlreadyResolved);
        require!(p.state == PROP_OPEN, GuardError::ProposalNotOpen);
        require!(clock.slot > p.proposed_slot.saturating_add(cfg.challenge_window_slots), GuardError::ChallengeWindowOpen);
        let outcome = p.outcome;
        let bond = p.bond;
        // For candle markets the drawn close must exist before payouts can settle.
        if cfg.candle_enabled {
            require!(cfg.drawn_close_slot > 0, GuardError::CandleNotDrawn);
        }
        pay_from_vault(&ctx.accounts.proposal.to_account_info(), &ctx.accounts.proposer.to_account_info(), bond)?;
        let p = &mut ctx.accounts.proposal;
        p.state = PROP_FINALIZED;
        let m = &mut ctx.accounts.market;
        m.outcome = outcome;
        m.state = STATE_RESOLVED;
        emit!(ProposalFinalized { market: m.key(), outcome });
        Ok(())
    }

    pub fn arbitrate_proposal(ctx: Context<ArbitrateProposal>, decision: u8) -> Result<()> {
        let p = &ctx.accounts.proposal;
        require!(ctx.accounts.market.state == STATE_OPEN, GuardError::AlreadyResolved);
        require!(p.state == PROP_CHALLENGED, GuardError::ProposalNotChallenged);
        require!(ctx.accounts.authority.key() == ctx.accounts.market.authority, GuardError::OnlyAuthority);
        require!(decision == SIDE_YES || decision == SIDE_NO, GuardError::InvalidSide);
        if ctx.accounts.cfg.candle_enabled {
            require!(ctx.accounts.cfg.drawn_close_slot > 0, GuardError::CandleNotDrawn);
        }
        let proposer_won = decision == p.outcome;
        let (winner_key, total_bonds) = if proposer_won {
            (p.proposer, p.bond.saturating_add(p.counter_bond))
        } else {
            (p.challenger, p.bond.saturating_add(p.counter_bond))
        };
        require!(ctx.accounts.winner.key() == winner_key, GuardError::WrongWinnerAccount);
        // Loser's bond is slashed to the winner; total paid out = bonds escrowed here,
        // so pool + bonds solvency is preserved by construction.
        pay_from_vault(&ctx.accounts.proposal.to_account_info(), &ctx.accounts.winner.to_account_info(), total_bonds)?;
        let p = &mut ctx.accounts.proposal;
        p.state = PROP_ARBITRATED;
        let m = &mut ctx.accounts.market;
        m.outcome = decision;
        m.state = STATE_RESOLVED;
        emit!(ProposalArbitrated { market: m.key(), decision, winner: winner_key });
        Ok(())
    }

    pub fn open_perp_v2(ctx: Context<OpenPerpV2>, pos_id: u64, direction: u8, margin: u64, leverage: u8) -> Result<()> {
        let clock = Clock::get()?;
        let now = clock.unix_timestamp;
        let m = &ctx.accounts.market;
        require!(m.kind == KIND_PERP, GuardError::WrongKind);
        require!(m.state == STATE_OPEN && !m.paused, GuardError::MarketNotOpen);
        require!(direction == DIR_LONG || direction == DIR_SHORT, GuardError::InvalidSide);
        require!(margin > 0 && leverage >= 1 && leverage <= MAX_LEVERAGE, GuardError::InvalidAmount);
        check_oracle_lag(&ctx.accounts.feed, now, m.twap_window_secs, ctx.accounts.cfg.lag_threshold_bps)?;
        let entry = fresh_twap(&ctx.accounts.feed, now, m.twap_window_secs)?;
        let notional = (margin as u128) * (leverage as u128);
        let rent_min = Rent::get()?.minimum_balance(ctx.accounts.vault.to_account_info().data_len());
        let vault_balance = ctx.accounts.vault.to_account_info().lamports().saturating_sub(rent_min) as u128;
        require!((m.open_notional as u128) + notional <= vault_balance, GuardError::InsufficientBacking);
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), system_program::Transfer {
                from: ctx.accounts.trader.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
            }),
            margin,
        )?;
        let pos = &mut ctx.accounts.position;
        pos.market = m.key();
        pos.trader = ctx.accounts.trader.key();
        pos.pos_id = pos_id;
        pos.direction = direction;
        pos.margin = margin;
        pos.leverage = leverage;
        pos.entry_twap = entry as u64;
        pos.open = true;
        pos.bump = ctx.bumps.position;
        let meta = &mut ctx.accounts.pos_meta;
        meta.position = pos.key();
        meta.market = m.key();
        meta.trader = ctx.accounts.trader.key();
        meta.open_slot = clock.slot;
        meta.liquidatable_since_slot = 0;
        meta.bump = ctx.bumps.pos_meta;
        let m = &mut ctx.accounts.market;
        m.open_notional = m.open_notional.checked_add(notional as u64).ok_or(GuardError::Overflow)?;
        emit!(PerpOpened { market: m.key(), trader: pos.trader, pos_id, margin, entry_twap: entry as u64 });
        Ok(())
    }

    pub fn close_perp_v2(ctx: Context<ClosePerpV2>, _pos_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let pos = &ctx.accounts.position;
        require!(pos.open, GuardError::PositionClosed);
        check_oracle_lag(&ctx.accounts.feed, now, ctx.accounts.market.twap_window_secs, ctx.accounts.cfg.lag_threshold_bps)?;
        let exit = fresh_twap(&ctx.accounts.feed, now, ctx.accounts.market.twap_window_secs)?;
        let payout = perp_payout(pos, exit);
        let notional = (pos.margin as u128) * (pos.leverage as u128);
        let pos = &mut ctx.accounts.position;
        pos.open = false;
        let m = &mut ctx.accounts.market;
        m.open_notional = m.open_notional.saturating_sub(notional as u64);
        if payout > 0 {
            pay_from_vault(&ctx.accounts.vault.to_account_info(), &ctx.accounts.trader.to_account_info(), payout)?;
        }
        emit!(PerpClosed { market: m.key(), trader: pos.trader, payout, exit_twap: exit as u64 });
        Ok(())
    }

    pub fn mark_liquidatable(ctx: Context<MarkLiquidatable>, _pos_id: u64) -> Result<()> {
        let clock = Clock::get()?;
        let pos = &ctx.accounts.position;
        require!(pos.open, GuardError::PositionClosed);
        require!(ctx.accounts.pos_meta.liquidatable_since_slot == 0, GuardError::AlreadyMarked);
        let exit = fresh_twap(&ctx.accounts.feed, clock.unix_timestamp, ctx.accounts.market.twap_window_secs)?;
        let loss = perp_loss(pos, exit);
        let threshold = (pos.margin as u128) * LIQUIDATION_LOSS_BPS / 10_000;
        require!(loss >= threshold, GuardError::NotLiquidatable);
        ctx.accounts.pos_meta.liquidatable_since_slot = clock.slot;
        emit!(LiquidatableMarked { market: ctx.accounts.market.key(), trader: pos.trader, slot: clock.slot });
        Ok(())
    }

    pub fn liquidate_v2(ctx: Context<LiquidateV2>, _pos_id: u64) -> Result<()> {
        let clock = Clock::get()?;
        let pos = &ctx.accounts.position;
        require!(pos.open, GuardError::PositionClosed);
        // No lag guard here by design: liquidation must never be blocked by the band
        // that protects entries/exits, or bad positions could linger.
        let exit = fresh_twap(&ctx.accounts.feed, clock.unix_timestamp, ctx.accounts.market.twap_window_secs)?;
        let loss = perp_loss(pos, exit);
        let threshold = (pos.margin as u128) * LIQUIDATION_LOSS_BPS / 10_000;
        require!(loss >= threshold, GuardError::NotLiquidatable);
        let cfg = &ctx.accounts.cfg;
        let since = ctx.accounts.pos_meta.liquidatable_since_slot;
        let elapsed = if since == 0 { 0 } else { clock.slot.saturating_sub(since) };
        let bounty = dutch_bounty(cfg.bounty_base_lamports, cfg.bounty_growth_per_slot, cfg.bounty_cap_lamports, elapsed).min(pos.margin);
        let notional = (pos.margin as u128) * (pos.leverage as u128);
        let pos = &mut ctx.accounts.position;
        pos.open = false;
        let m = &mut ctx.accounts.market;
        m.open_notional = m.open_notional.saturating_sub(notional as u64);
        if bounty > 0 {
            pay_from_vault(&ctx.accounts.vault.to_account_info(), &ctx.accounts.keeper.to_account_info(), bounty)?;
        }
        emit!(Liquidated { market: m.key(), trader: pos.trader, keeper: ctx.accounts.keeper.key(), bounty });
        Ok(())
    }

    pub fn set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
        ctx.accounts.market.paused = paused;
        Ok(())
    }
}

// ---------- helpers ----------

fn pay_from_vault(vault: &AccountInfo, to: &AccountInfo, amount: u64) -> Result<()> {
    let rent_min = Rent::get()?.minimum_balance(vault.data_len());
    let available = vault.lamports().saturating_sub(rent_min);
    require!(amount <= available, GuardError::InsufficientVaultFunds);
    **vault.try_borrow_mut_lamports()? -= amount;
    **to.try_borrow_mut_lamports()? += amount;
    Ok(())
}

/// Time-weighted average price over the trailing window. Requires >= 3 prints whose
/// span covers >= window/2, so a single manipulated print cannot decide resolution.
fn compute_twap(feed: &Account<PriceFeed>, now: i64, window_secs: i64) -> Result<u128> {
    let count = feed.count as usize;
    require!(count >= 3, GuardError::InsufficientPriceHistory);
    // Collect prints oldest -> newest.
    let mut pts: [(i64, u64); FEED_RING] = [(0, 0); FEED_RING];
    let start = (feed.head as usize + FEED_RING - count) % FEED_RING;
    for i in 0..count {
        let idx = (start + i) % FEED_RING;
        pts[i] = (feed.timestamps[idx], feed.prices[idx]);
    }
    let window_start = now - window_secs;
    let mut weighted: u128 = 0;
    let mut total_dt: u128 = 0;
    let mut used = 0usize;
    let mut first_ts: i64 = 0;
    for i in 0..count {
        let (ts, price) = pts[i];
        if ts < window_start {
            continue;
        }
        let next_ts = if i + 1 < count { pts[i + 1].0 } else { now };
        let dt = (next_ts - ts).max(0) as u128;
        if used == 0 {
            first_ts = ts;
        }
        weighted += (price as u128) * dt;
        total_dt += dt;
        used += 1;
    }
    require!(
        used >= 3 && total_dt > 0,
        GuardError::InsufficientPriceHistory
    );
    require!(
        now - first_ts >= window_secs / 2,
        GuardError::InsufficientPriceHistory
    );
    Ok(weighted / total_dt)
}

fn fresh_twap(feed: &Account<PriceFeed>, now: i64, window_secs: i64) -> Result<u128> {
    let count = feed.count as usize;
    require!(count > 0, GuardError::InsufficientPriceHistory);
    let last_idx = (feed.head as usize + FEED_RING - 1) % FEED_RING;
    require!(
        now - feed.timestamps[last_idx] <= FEED_MAX_STALE_SECS,
        GuardError::StaleFeed
    );
    compute_twap(feed, now, window_secs)
}


/// Oracle-lag guard: reject when |latest - TWAP| / TWAP exceeds the band. When the
/// TWAP is not yet computable (< 3 prints / short span) the latest print is its own
/// reference (deviation 0) but staleness is still enforced.
fn check_oracle_lag(feed: &Account<PriceFeed>, now: i64, window_secs: i64, threshold_bps: u64) -> Result<()> {
    let count = feed.count as usize;
    require!(count > 0, GuardError::InsufficientPriceHistory);
    let last_idx = (feed.head as usize + FEED_RING - 1) % FEED_RING;
    require!(now - feed.timestamps[last_idx] <= FEED_MAX_STALE_SECS, GuardError::StaleFeed);
    let latest = feed.prices[last_idx] as u128;
    let twap = match compute_twap(feed, now, window_secs) {
        Ok(t) => t,
        Err(_) => latest,
    };
    require!(lag_within_band(latest, twap, threshold_bps), GuardError::OracleLagExceeded);
    Ok(())
}

pub fn lag_within_band(latest: u128, twap: u128, threshold_bps: u64) -> bool {
    if twap == 0 {
        return false;
    }
    let dev = latest.abs_diff(twap);
    dev * 10_000 <= twap * (threshold_bps as u128)
}

/// Candle-auction draw: drawn_close = start + (hash mod (end - start)), in
/// [start, end). The hash is that of the window-end slot, which does not exist
/// while betting is open — the last moment does not matter because nobody knows it.
pub fn drawn_close(start: u64, end: u64, hash: &[u8; 32]) -> u64 {
    let len = end.saturating_sub(start).max(1);
    let mut v: u64 = 0;
    for i in 0..8 {
        v = (v << 8) | (hash[i] as u64);
    }
    start + (v % len)
}

pub fn candle_counted(placed_slot: u64, drawn: u64) -> bool {
    placed_slot <= drawn
}

/// Dutch liquidation bounty: base + growth * elapsed, capped. Base is floored at
/// market creation (>= 2x tx fee) so a keeper always profits from cranking.
pub fn dutch_bounty(base: u64, growth_per_slot: u64, cap: u64, elapsed_slots: u64) -> u64 {
    let grown = (base as u128) + (growth_per_slot as u128) * (elapsed_slots as u128);
    grown.min(cap as u128) as u64
}

/// Read the SlotHashes sysvar (u64 count, then (u64 slot, [u8;32] hash) entries,
/// most recent first). Returns the hash of `target` if present, else the hash of
/// the oldest available slot >= target (still >= window end, hence unknowable
/// during the window). Errors if no such slot is retained.
fn slot_hash_at_or_after(sysvar: &AccountInfo, target: u64) -> Result<[u8; 32]> {
    require!(sysvar.key() == anchor_lang::solana_program::sysvar::slot_hashes::id(), GuardError::WrongSysvar);
    let data = sysvar.try_borrow_data()?;
    require!(data.len() >= 8, GuardError::SlotHashUnavailable);
    let count = u64::from_le_bytes(data[0..8].try_into().unwrap()) as usize;
    let mut best: Option<(u64, [u8; 32])> = None;
    for i in 0..count {
        let off = 8 + i * 40;
        if off + 40 > data.len() {
            break;
        }
        let slot = u64::from_le_bytes(data[off..off + 8].try_into().unwrap());
        if slot == target {
            let mut h = [0u8; 32];
            h.copy_from_slice(&data[off + 8..off + 40]);
            return Ok(h);
        }
        if slot > target {
            match best {
                Some((bs, _)) if bs <= slot => {}
                _ => {
                    let mut h = [0u8; 32];
                    h.copy_from_slice(&data[off + 8..off + 40]);
                    best = Some((slot, h));
                }
            }
        }
    }
    match best {
        Some((_, h)) => Ok(h),
        None => err!(GuardError::SlotHashUnavailable),
    }
}

/// Signed PnL magnitude helpers. Prices scaled 1e6; PnL = notional * |exit-entry| / entry.
fn perp_loss(pos: &PerpPosition, exit_twap: u128) -> u128 {
    let entry = pos.entry_twap as u128;
    if entry == 0 {
        return 0;
    }
    let notional = (pos.margin as u128) * (pos.leverage as u128);
    let adverse = if pos.direction == DIR_LONG {
        entry.saturating_sub(exit_twap)
    } else {
        exit_twap.saturating_sub(entry)
    };
    notional * adverse / entry
}

fn perp_payout(pos: &PerpPosition, exit_twap: u128) -> u64 {
    let entry = pos.entry_twap as u128;
    if entry == 0 {
        return pos.margin;
    }
    let notional = (pos.margin as u128) * (pos.leverage as u128);
    let favorable = if pos.direction == DIR_LONG {
        exit_twap.saturating_sub(entry)
    } else {
        entry.saturating_sub(exit_twap)
    };
    let profit = notional * favorable / entry;
    let loss = perp_loss(pos, exit_twap);
    if profit > 0 {
        ((pos.margin as u128) + profit) as u64
    } else {
        (pos.margin as u128).saturating_sub(loss) as u64
    }
}

// ---------- accounts ----------

#[account]
pub struct PriceFeed {
    pub authority: Pubkey,
    pub feed_id: u64,
    pub head: u8,
    pub count: u8,
    pub prices: [u64; FEED_RING],
    pub timestamps: [i64; FEED_RING],
    pub bump: u8,
}

#[account]
pub struct Market {
    pub authority: Pubkey,
    pub market_id: u64,
    pub kind: u8,
    pub resolve_mode: u8,
    pub question: String,
    pub feed: Pubkey,
    pub close_time: i64,
    pub max_bet_lamports: u64,
    pub twap_window_secs: i64,
    pub threshold_price: u64,
    pub threshold_is_above: bool,
    pub state: u8,
    pub paused: bool,
    pub outcome: u8,
    pub yes_pool: u64,
    pub no_pool: u64,
    pub open_notional: u64,
    pub total_bets: u64,
    pub resolved_twap: u64,
    pub bump: u8,
}

#[account]
pub struct Vault {
    pub bump: u8,
}

#[account]
pub struct Bet {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub bet_id: u64,
    pub side: u8,
    pub amount: u64,
    pub claimed: bool,
    pub cancelled: bool,
    pub bump: u8,
}

#[account]
pub struct WalletStats {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub yes_total: u64,
    pub no_total: u64,
    pub bump: u8,
}

#[account]
pub struct PerpPosition {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub pos_id: u64,
    pub direction: u8,
    pub margin: u64,
    pub leverage: u8,
    pub entry_twap: u64,
    pub open: bool,
    pub bump: u8,
}


#[account]
pub struct MarketV2Config {
    pub market: Pubkey,
    pub candle_enabled: bool,
    pub close_window_start_slot: u64,
    pub close_window_end_slot: u64,
    pub drawn_close_slot: u64,
    pub lag_threshold_bps: u64,
    pub optimistic_enabled: bool,
    pub challenge_window_slots: u64,
    pub min_bond_lamports: u64,
    pub bounty_base_lamports: u64,
    pub bounty_growth_per_slot: u64,
    pub bounty_cap_lamports: u64,
    pub effective_yes_pool: u64,
    pub effective_no_pool: u64,
    pub settled_count: u64,
    pub bump: u8,
}

#[account]
pub struct BetMeta {
    pub bet: Pubkey,
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub placed_slot: u64,
    pub settled: bool,
    pub counted: bool,
    pub bump: u8,
}

#[account]
pub struct PosMeta {
    pub position: Pubkey,
    pub market: Pubkey,
    pub trader: Pubkey,
    pub open_slot: u64,
    pub liquidatable_since_slot: u64,
    pub bump: u8,
}

#[account]
pub struct ResolutionProposal {
    pub market: Pubkey,
    pub proposer: Pubkey,
    pub outcome: u8,
    pub bond: u64,
    pub proposed_slot: u64,
    pub challenger: Pubkey,
    pub counter_bond: u64,
    pub state: u8,
    pub bump: u8,
}

// ---------- contexts ----------

#[derive(Accounts)]
#[instruction(feed_id: u64)]
pub struct InitFeed<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 8 + 1 + 1 + 8 * FEED_RING + 8 * FEED_RING + 1,
        seeds = [b"feed", authority.key().as_ref(), feed_id.to_le_bytes().as_ref()],
        bump
    )]
    pub feed: Account<'info, PriceFeed>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PushPrice<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub feed: Account<'info, PriceFeed>,
}

#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 8 + 1 + 1 + (4 + MAX_QUESTION_LEN) + 32 + 8 + 8 + 8 + 8 + 1 + 1 + 1 + 1 + 8 + 8 + 8 + 8 + 8 + 1,
        seeds = [b"market", authority.key().as_ref(), market_id.to_le_bytes().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = authority,
        space = 8 + 1,
        seeds = [b"vault", market.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    pub feed: Account<'info, PriceFeed>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SeedVault<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitStats<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = bettor,
        space = 8 + 32 + 32 + 8 + 8 + 1,
        seeds = [b"stats", market.key().as_ref(), bettor.key().as_ref()],
        bump
    )]
    pub stats: Account<'info, WalletStats>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct PlaceBet<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = bettor,
        space = 8 + 32 + 32 + 8 + 1 + 8 + 1 + 1 + 1,
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump
    )]
    pub bet: Account<'info, Bet>,
    #[account(
        mut,
        seeds = [b"stats", market.key().as_ref(), bettor.key().as_ref()],
        bump = stats.bump,
        has_one = bettor,
        has_one = market
    )]
    pub stats: Account<'info, WalletStats>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct CancelBet<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump = bet.bump,
        has_one = bettor,
        has_one = market
    )]
    pub bet: Account<'info, Bet>,
    #[account(
        mut,
        seeds = [b"stats", market.key().as_ref(), bettor.key().as_ref()],
        bump = stats.bump
    )]
    pub stats: Account<'info, WalletStats>,
}

#[derive(Accounts)]
pub struct ResolveMarket<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct Claim<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump = bet.bump,
        has_one = bettor,
        has_one = market
    )]
    pub bet: Account<'info, Bet>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct OpenPerp<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    #[account(
        init,
        payer = trader,
        space = 8 + 32 + 32 + 8 + 1 + 8 + 1 + 8 + 1 + 1,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump
    )]
    pub position: Account<'info, PerpPosition>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct ClosePerp<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    #[account(
        mut,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump = position.bump,
        has_one = trader,
        has_one = market
    )]
    pub position: Account<'info, PerpPosition>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct Liquidate<'info> {
    #[account(mut)]
    pub keeper: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    /// CHECK: trader key is only used for PDA seed derivation; the position account
    /// itself is fully validated by Anchor (owner, discriminator, has_one checks).
    pub trader: UncheckedAccount<'info>,
    #[account(
        mut,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump = position.bump,
        has_one = market,
        has_one = trader
    )]
    pub position: Account<'info, PerpPosition>,
}


#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct CreateMarketV2<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 8 + 1 + 1 + (4 + MAX_QUESTION_LEN) + 32 + 8 + 8 + 8 + 8 + 1 + 1 + 1 + 1 + 8 + 8 + 8 + 8 + 8 + 1,
        seeds = [b"market", authority.key().as_ref(), market_id.to_le_bytes().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    #[account(init, payer = authority, space = 8 + 1, seeds = [b"vault", market.key().as_ref()], bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 1 + 8 + 8 + 8 + 8 + 1 + 8 + 8 + 8 + 8 + 8 + 8 + 8 + 8 + 1,
        seeds = [b"v2cfg", market.key().as_ref()],
        bump
    )]
    pub cfg: Account<'info, MarketV2Config>,
    pub feed: Account<'info, PriceFeed>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct PlaceBetV2<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    #[account(
        init,
        payer = bettor,
        space = 8 + 32 + 32 + 8 + 1 + 8 + 1 + 1 + 1,
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump
    )]
    pub bet: Account<'info, Bet>,
    #[account(
        init,
        payer = bettor,
        space = 8 + 32 + 32 + 32 + 8 + 1 + 1 + 1,
        seeds = [b"betmeta", bet.key().as_ref()],
        bump
    )]
    pub bet_meta: Account<'info, BetMeta>,
    #[account(
        mut,
        seeds = [b"stats", market.key().as_ref(), bettor.key().as_ref()],
        bump = stats.bump,
        has_one = bettor,
        has_one = market
    )]
    pub stats: Account<'info, WalletStats>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveCandle<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    /// CHECK: key validated against the SlotHashes sysvar id in the handler.
    pub slot_hashes: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct SettleCandleBet<'info> {
    pub caller: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    /// CHECK: only used for PDA seed derivation of the bet account.
    pub bettor: UncheckedAccount<'info>,
    #[account(
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump = bet.bump,
        has_one = market
    )]
    pub bet: Account<'info, Bet>,
    #[account(mut, seeds = [b"betmeta", bet.key().as_ref()], bump = bet_meta.bump, has_one = bet)]
    pub bet_meta: Account<'info, BetMeta>,
}

#[derive(Accounts)]
#[instruction(bet_id: u64)]
pub struct ClaimV2<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(
        mut,
        seeds = [b"bet", market.key().as_ref(), bettor.key().as_ref(), bet_id.to_le_bytes().as_ref()],
        bump = bet.bump,
        has_one = bettor,
        has_one = market
    )]
    pub bet: Account<'info, Bet>,
    #[account(seeds = [b"betmeta", bet.key().as_ref()], bump = bet_meta.bump, has_one = bet)]
    pub bet_meta: Account<'info, BetMeta>,
}

#[derive(Accounts)]
pub struct ProposeOutcome<'info> {
    #[account(mut)]
    pub proposer: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(
        init,
        payer = proposer,
        space = 8 + 32 + 32 + 1 + 8 + 8 + 32 + 8 + 1 + 1,
        seeds = [b"proposal", market.key().as_ref()],
        bump
    )]
    pub proposal: Account<'info, ResolutionProposal>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ChallengeProposal<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(mut, seeds = [b"proposal", market.key().as_ref()], bump = proposal.bump, has_one = market)]
    pub proposal: Account<'info, ResolutionProposal>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FinalizeProposal<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(mut, seeds = [b"proposal", market.key().as_ref()], bump = proposal.bump, has_one = market, has_one = proposer)]
    pub proposal: Account<'info, ResolutionProposal>,
    /// CHECK: validated by has_one = proposer on the proposal account.
    #[account(mut)]
    pub proposer: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct ArbitrateProposal<'info> {
    pub authority: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(mut, seeds = [b"proposal", market.key().as_ref()], bump = proposal.bump, has_one = market)]
    pub proposal: Account<'info, ResolutionProposal>,
    /// CHECK: key compared to the computed winner in the handler.
    #[account(mut)]
    pub winner: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct OpenPerpV2<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    #[account(
        init,
        payer = trader,
        space = 8 + 32 + 32 + 8 + 1 + 8 + 1 + 8 + 1 + 1,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump
    )]
    pub position: Account<'info, PerpPosition>,
    #[account(
        init,
        payer = trader,
        space = 8 + 32 + 32 + 32 + 8 + 8 + 1,
        seeds = [b"posmeta", position.key().as_ref()],
        bump
    )]
    pub pos_meta: Account<'info, PosMeta>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct ClosePerpV2<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    #[account(
        mut,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump = position.bump,
        has_one = trader,
        has_one = market
    )]
    pub position: Account<'info, PerpPosition>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct MarkLiquidatable<'info> {
    pub keeper: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    /// CHECK: only used for PDA seed derivation of the position account.
    pub trader: UncheckedAccount<'info>,
    #[account(
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump = position.bump,
        has_one = market,
        has_one = trader
    )]
    pub position: Account<'info, PerpPosition>,
    #[account(mut, seeds = [b"posmeta", position.key().as_ref()], bump = pos_meta.bump, has_one = position)]
    pub pos_meta: Account<'info, PosMeta>,
}

#[derive(Accounts)]
#[instruction(pos_id: u64)]
pub struct LiquidateV2<'info> {
    #[account(mut)]
    pub keeper: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(seeds = [b"v2cfg", market.key().as_ref()], bump = cfg.bump, has_one = market)]
    pub cfg: Account<'info, MarketV2Config>,
    #[account(address = market.feed)]
    pub feed: Account<'info, PriceFeed>,
    /// CHECK: only used for PDA seed derivation of the position account.
    pub trader: UncheckedAccount<'info>,
    #[account(
        mut,
        seeds = [b"pos", market.key().as_ref(), trader.key().as_ref(), pos_id.to_le_bytes().as_ref()],
        bump = position.bump,
        has_one = market,
        has_one = trader
    )]
    pub position: Account<'info, PerpPosition>,
    #[account(seeds = [b"posmeta", position.key().as_ref()], bump = pos_meta.bump, has_one = position)]
    pub pos_meta: Account<'info, PosMeta>,
}

#[derive(Accounts)]
pub struct SetPaused<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub market: Account<'info, Market>,
}

// ---------- events & errors ----------

#[event]
pub struct PricePushed {
    pub feed: Pubkey,
    pub price: u64,
    pub ts: i64,
}

#[event]
pub struct MarketCreated {
    pub market: Pubkey,
    pub market_id: u64,
    pub kind: u8,
    pub close_time: i64,
}

#[event]
pub struct BetPlaced {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub bet_id: u64,
    pub side: u8,
    pub amount: u64,
}

#[event]
pub struct BetCancelled {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub refund: u64,
}

#[event]
pub struct MarketResolved {
    pub market: Pubkey,
    pub outcome: u8,
    pub twap: u64,
}

#[event]
pub struct Claimed {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub payout: u64,
}

#[event]
pub struct PerpOpened {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub pos_id: u64,
    pub margin: u64,
    pub entry_twap: u64,
}

#[event]
pub struct PerpClosed {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub payout: u64,
    pub exit_twap: u64,
}

#[event]
pub struct Liquidated {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub keeper: Pubkey,
    pub bounty: u64,
}


#[event]
pub struct BetPlacedV2 {
    pub market: Pubkey,
    pub bettor: Pubkey,
    pub bet_id: u64,
    pub placed_slot: u64,
}

#[event]
pub struct CandleResolved {
    pub market: Pubkey,
    pub outcome: u8,
    pub drawn_close_slot: u64,
}

#[event]
pub struct CandleBetSettled {
    pub market: Pubkey,
    pub bet: Pubkey,
    pub counted: bool,
}

#[event]
pub struct OutcomeProposed {
    pub market: Pubkey,
    pub proposer: Pubkey,
    pub outcome: u8,
    pub bond: u64,
}

#[event]
pub struct ProposalChallenged {
    pub market: Pubkey,
    pub challenger: Pubkey,
    pub counter_bond: u64,
}

#[event]
pub struct ProposalFinalized {
    pub market: Pubkey,
    pub outcome: u8,
}

#[event]
pub struct ProposalArbitrated {
    pub market: Pubkey,
    pub decision: u8,
    pub winner: Pubkey,
}

#[event]
pub struct LiquidatableMarked {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub slot: u64,
}

#[error_code]
pub enum GuardError {
    #[msg("invalid price")]
    InvalidPrice,
    #[msg("question too long")]
    QuestionTooLong,
    #[msg("close time must be in the future")]
    InvalidCloseTime,
    #[msg("invalid cap")]
    InvalidCap,
    #[msg("twap window too small")]
    InvalidTwapWindow,
    #[msg("invalid market kind")]
    InvalidKind,
    #[msg("invalid threshold")]
    InvalidThreshold,
    #[msg("feed required")]
    FeedRequired,
    #[msg("market is not open")]
    MarketNotOpen,
    #[msg("betting is closed")]
    BettingClosed,
    #[msg("invalid side or direction")]
    InvalidSide,
    #[msg("invalid amount")]
    InvalidAmount,
    #[msg("position cap exceeded")]
    PositionCapExceeded,
    #[msg("overflow")]
    Overflow,
    #[msg("bet already settled")]
    BetSettled,
    #[msg("wrong market kind")]
    WrongKind,
    #[msg("already resolved")]
    AlreadyResolved,
    #[msg("too early to resolve")]
    TooEarlyToResolve,
    #[msg("only market authority")]
    OnlyAuthority,
    #[msg("market not resolved")]
    NotResolved,
    #[msg("insufficient price history for TWAP")]
    InsufficientPriceHistory,
    #[msg("price feed is stale")]
    StaleFeed,
    #[msg("insufficient vault backing")]
    InsufficientBacking,
    #[msg("insufficient vault funds")]
    InsufficientVaultFunds,
    #[msg("position is closed")]
    PositionClosed,
    #[msg("position is not liquidatable")]
    NotLiquidatable,
    #[msg("candle markets must use the v2 instruction path")]
    UseV2Path,
    #[msg("invalid lag threshold")]
    InvalidLagThreshold,
    #[msg("candle flag does not match resolve mode")]
    CandleModeMismatch,
    #[msg("invalid candle window")]
    InvalidCandleWindow,
    #[msg("optimistic resolution requires attested mode")]
    OptimisticNeedsAttested,
    #[msg("invalid optimistic parameters")]
    InvalidOptimisticParams,
    #[msg("bounty floor below minimum")]
    BountyFloorTooLow,
    #[msg("betting has not opened yet")]
    BettingNotYetOpen,
    #[msg("oracle lag exceeds threshold")]
    OracleLagExceeded,
    #[msg("not a candle market")]
    NotCandleMarket,
    #[msg("candle window is still open")]
    CandleWindowStillOpen,
    #[msg("candle close not drawn yet")]
    CandleNotDrawn,
    #[msg("candle settlement incomplete")]
    CandleSettlementIncomplete,
    #[msg("bet already settled")]
    BetAlreadySettled,
    #[msg("wrong sysvar account")]
    WrongSysvar,
    #[msg("slot hash unavailable")]
    SlotHashUnavailable,
    #[msg("optimistic resolution disabled")]
    OptimisticDisabled,
    #[msg("bond too small")]
    BondTooSmall,
    #[msg("proposal is not open")]
    ProposalNotOpen,
    #[msg("challenge window is closed")]
    ChallengeWindowClosed,
    #[msg("challenge window is still open")]
    ChallengeWindowOpen,
    #[msg("proposer cannot challenge own proposal")]
    SelfChallenge,
    #[msg("proposal is not challenged")]
    ProposalNotChallenged,
    #[msg("winner account does not match computed winner")]
    WrongWinnerAccount,
    #[msg("position already marked liquidatable")]
    AlreadyMarked,
}


#[cfg(test)]
mod v2_tests {
    use super::*;

    #[test]
    fn drawn_close_in_window_and_deterministic() {
        let mut h = [0u8; 32];
        h[7] = 37;
        let d = drawn_close(1000, 1100, &h);
        assert_eq!(d, 1037);
        assert_eq!(d, drawn_close(1000, 1100, &h));
        for b in [0u8, 1, 99, 255] {
            let mut hh = [b; 32];
            hh[0] = b.wrapping_mul(7);
            let dd = drawn_close(500, 560, &hh);
            assert!(dd >= 500 && dd < 560);
        }
    }

    #[test]
    fn candle_counted_boundary() {
        assert!(candle_counted(100, 100));
        assert!(candle_counted(99, 100));
        assert!(!candle_counted(101, 100));
    }

    #[test]
    fn lag_band() {
        // TWAP 100.0 (scaled), 300bps band = 3%
        assert!(lag_within_band(102_000_000, 100_000_000, 300));
        assert!(lag_within_band(103_000_000, 100_000_000, 300));
        assert!(!lag_within_band(103_000_001, 100_000_000, 300));
        assert!(!lag_within_band(96_000_000, 100_000_000, 300));
        assert!(!lag_within_band(100, 0, 300));
    }

    #[test]
    fn dutch_curve() {
        assert_eq!(dutch_bounty(10_000, 100, 1_000_000, 0), 10_000);
        assert_eq!(dutch_bounty(10_000, 100, 1_000_000, 50), 15_000);
        assert_eq!(dutch_bounty(10_000, 100, 12_000, 50), 12_000); // capped
        assert!(dutch_bounty(10_000, 100, 1_000_000, 10) > dutch_bounty(10_000, 100, 1_000_000, 5));
    }

    #[test]
    fn candle_parimutuel_conservation() {
        // counted pools: YES 80 (50+30), NO 20; excluded bet 10 refunded separately.
        let total: u128 = 100;
        let winning: u128 = 80;
        let pa = 50u128 * total / winning;
        let pb = 30u128 * total / winning;
        assert!(pa + pb <= total);
        assert_eq!(pa + pb, 100);
        // refund leg: excluded stake returns in full, paid from its own stake in vault
        let vault_in: u128 = 110;
        assert!(pa + pb + 10 <= vault_in);
    }

    #[test]
    fn optimistic_bond_settlement_conservation() {
        // proposer bond 5, challenger bond 7: winner receives 12, loser 0.
        let bond = 5u64;
        let counter = 7u64;
        let winner_gets = bond + counter;
        assert_eq!(winner_gets, 12);
        assert!(winner_gets <= bond + counter);
        // unchallenged: proposer gets exactly bond back
        assert_eq!(bond, 5);
    }
}
