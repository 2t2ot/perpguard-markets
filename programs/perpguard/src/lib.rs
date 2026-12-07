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

declare_id!("PGrd111111111111111111111111111111111111111");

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
        stats.bump = ctx.bumps.stats;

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
}
