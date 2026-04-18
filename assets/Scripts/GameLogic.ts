import { GameConfig, GameState, CardPile, Card, CardColor } from './GameData';

// 洗牌算法 (Fisher-Yates)
function shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 创建一副牌 (红蓝各1-5)
function createDeck(): Card[] {
    const deck: Card[] = [];
    for (let repeat = 0; repeat < 2; repeat++) {
        for (const value of GameConfig.RED_CARDS) {
            deck.push({ color: CardColor.Red, value });
        }
        for (const value of GameConfig.BLUE_CARDS) {
            deck.push({ color: CardColor.Blue, value });
        }
    }
    return shuffle(deck);
}

// 初始化游戏状态
export function initGame(): GameState {
    const deck = createDeck();
    const piles: CardPile[] = [];
    
    // 平均分配到4堆
    for (let i = 0; i < GameConfig.PILE_COUNT; i++) {
        const pileCards = deck.slice(i * GameConfig.CARDS_PER_PILE, (i + 1) * GameConfig.CARDS_PER_PILE);
        piles.push({
            cards: pileCards,
            revealCount: pileCards.length > 0 ? 1 : 0
        });
    }
    
    return {
        piles,
        movesLeft: GameConfig.TOTAL_MOVES,
        targetHP: GameConfig.DRAGON_START_HP,
        dragonMagicResist: randomInt(GameConfig.DRAGON_RESIST_MIN, GameConfig.DRAGON_RESIST_MAX),
        dragonPhysicalResist: randomInt(GameConfig.DRAGON_RESIST_MIN, GameConfig.DRAGON_RESIST_MAX),
        gameOver: false,
        won: false
    };
}

export function rollDragonResistances(state: GameState): void {
    state.dragonMagicResist = randomInt(GameConfig.DRAGON_RESIST_MIN, GameConfig.DRAGON_RESIST_MAX);
    state.dragonPhysicalResist = randomInt(GameConfig.DRAGON_RESIST_MIN, GameConfig.DRAGON_RESIST_MAX);
}

// 获取一堆当前可见牌（返回顺序：从底到顶）
export function getVisibleCards(pile: CardPile): Card[] {
    if (pile.cards.length === 0 || pile.revealCount <= 0) return [];
    const revealCount = Math.min(pile.revealCount, pile.cards.length);
    return pile.cards.slice(pile.cards.length - revealCount);
}

// 检查一堆顶部的可见牌是否是连续的
// 返回连续牌的数量（从顶部开始）
export function getTopConsecutiveCount(pile: CardPile): number {
    const visibleCards = getVisibleCards(pile);
    if (visibleCards.length === 0) return 0;

    const topCard = visibleCards[visibleCards.length - 1];
    let count = 1;

    // 只在可见牌内，从顶部往下检查连续同色
    let prevValue = topCard.value;
    for (let i = visibleCards.length - 2; i >= 0; i--) {
        const card = visibleCards[i];
        if (card.color === topCard.color && card.value === prevValue + 1) {
            count++;
            prevValue = card.value;
        } else {
            break;
        }
    }
    
    return count;
}

// 获取顶部可搬运连续段（返回顺序：从顶到底）
export function getTopMovableCards(pile: CardPile): Card[] {
    const visibleCards = getVisibleCards(pile);
    if (visibleCards.length === 0) return [];

    const topCard = visibleCards[visibleCards.length - 1];
    const movable: Card[] = [topCard];
    let prevValue = topCard.value;

    for (let i = visibleCards.length - 2; i >= 0; i--) {
        const card = visibleCards[i];
        if (card.color === topCard.color && card.value === prevValue + 1) {
            movable.push(card);
            prevValue = card.value;
        } else {
            break;
        }
    }

    return movable;
}

// 获取一堆顶部的牌信息
export function getTopCard(pile: CardPile): Card | null {
    const visibleCards = getVisibleCards(pile);
    if (visibleCards.length === 0) return null;
    return visibleCards[visibleCards.length - 1];
}

// 检查是否可以移动 (规则: 只能移走可见的连续同色小牌)
export function canMovePile(pile: CardPile): boolean {
    return getTopMovableCards(pile).length > 0;
}

// 将 source 顶部可搬运段尝试放到 target，允许部分放置
// 规则：
// 1) 目标空堆：可全部放下
// 2) 目标非空：仅能放下与目标顶牌同色且值小于目标顶牌的前缀牌
// 返回 movedCount（成功放下张数）与 returnCount（未放下返回原堆张数）
export function movePileToPile(state: GameState, sourceIndex: number, targetIndex: number): { success: boolean, movedCount: number, returnCount: number } {
    if (state.gameOver) return { success: false, movedCount: 0, returnCount: 0 };
    if (sourceIndex === targetIndex) return { success: false, movedCount: 0, returnCount: 0 };
    if (sourceIndex < 0 || sourceIndex >= state.piles.length) return { success: false, movedCount: 0, returnCount: 0 };
    if (targetIndex < 0 || targetIndex >= state.piles.length) return { success: false, movedCount: 0, returnCount: 0 };

    const sourcePile = state.piles[sourceIndex];
    const targetPile = state.piles[targetIndex];
    const movableCards = getTopMovableCards(sourcePile); // 顶->底
    if (movableCards.length === 0) return { success: false, movedCount: 0, returnCount: 0 };

    let movableCount = movableCards.length;
    const targetTop = getTopCard(targetPile);

    if (targetTop) {
        movableCount = 0;
        for (const card of movableCards) {
            if (card.color === targetTop.color && card.value < targetTop.value) {
                movableCount++;
            } else {
                break;
            }
        }
    }

    if (movableCount <= 0) {
        return { success: false, movedCount: 0, returnCount: movableCards.length };
    }

    // 从 source 顶部切出可放下部分（顺序：底->顶）
    const sourceLen = sourcePile.cards.length;
    const movedSegment = sourcePile.cards.splice(sourceLen - movableCount, movableCount);
    targetPile.cards.push(...movedSegment);

    // 调整 revealCount：source 仅扣减，不在此处自动翻牌。
    const sourceRevealAfter = Math.max(0, sourcePile.revealCount - movableCount);
    sourcePile.revealCount = Math.min(sourcePile.cards.length, sourceRevealAfter);

    // 目标堆新增的牌默认视为可见
    targetPile.revealCount = Math.min(targetPile.cards.length, targetPile.revealCount + movableCount);

    return {
        success: true,
        movedCount: movableCount,
        returnCount: movableCards.length - movableCount
    };
}

// 当玩家手上没有牌时调用：若某堆仍有牌但可见数为 0，则翻开顶牌
export function revealTopWhenIdle(state: GameState): void {
    for (const pile of state.piles) {
        if (pile.cards.length > 0 && pile.revealCount <= 0) {
            pile.revealCount = 1;
        }
        if (pile.revealCount > pile.cards.length) {
            pile.revealCount = pile.cards.length;
        }
    }
}

// 将 source 顶部已拿起的牌段打到伤害区
export function attackPickedCards(state: GameState, sourceIndex: number, pickedCount: number): { success: boolean, damage: number } {
    if (state.gameOver) return { success: false, damage: 0 };
    if (sourceIndex < 0 || sourceIndex >= state.piles.length) return { success: false, damage: 0 };
    if (pickedCount <= 0) return { success: false, damage: 0 };

    const sourcePile = state.piles[sourceIndex];
    const movable = getTopMovableCards(sourcePile);
    if (movable.length < pickedCount) return { success: false, damage: 0 };

    const topColor = sourcePile.cards[sourcePile.cards.length - 1]?.color;
    const resistance = topColor === CardColor.Blue ? state.dragonMagicResist : state.dragonPhysicalResist;

    let damage = 0;
    for (let i = 0; i < pickedCount; i++) {
        const card = sourcePile.cards.pop();
        if (!card) break;
        damage += card.value;
    }

    sourcePile.revealCount = Math.max(0, Math.min(sourcePile.cards.length, sourcePile.revealCount - pickedCount));

    damage = Math.max(0, damage - resistance);

    state.movesLeft--;
    state.targetHP -= damage;

    if (state.targetHP <= 0) {
        state.targetHP = 0;
        state.gameOver = true;
        state.won = true;
    } else if (state.movesLeft <= 0) {
        state.gameOver = true;
        state.won = false;
    }

    return { success: true, damage };
}

// 执行移动 - 移走顶部连续牌并返回伤害值
export function movePile(state: GameState, pileIndex: number): { success: boolean, damage: number } {
    if (state.gameOver) return { success: false, damage: 0 };
    if (pileIndex < 0 || pileIndex >= state.piles.length) return { success: false, damage: 0 };
    
    const pile = state.piles[pileIndex];
    if (!canMovePile(pile)) return { success: false, damage: 0 };
    
    // 计算要移走的牌数和伤害值
    const consecutiveCount = getTopConsecutiveCount(pile);
    let damage = 0;
    
    // 移走顶部连续牌
    for (let i = 0; i < consecutiveCount; i++) {
        const card = pile.cards.pop()!;
        damage += card.value;
    }
    
    // 消耗一次移动
    state.movesLeft--;
    
    // 扣除目标血量
    state.targetHP -= damage;
    
    // 检查胜负
    if (state.targetHP <= 0) {
        state.gameOver = true;
        state.won = true;
        state.targetHP = 0;
    } else if (state.movesLeft <= 0) {
        state.gameOver = true;
        state.won = false;
    }
    
    return { success: true, damage };
}

// 检查是否还有有效移动
export function hasValidMoves(state: GameState): boolean {
    return state.piles.some(pile => canMovePile(pile));
}

// 获取游戏状态摘要
export function getGameSummary(state: GameState): string {
    const topCards = state.piles.map((pile, i) => {
        const top = getTopCard(pile);
        return `Pile${i + 1}: ${top ? `${top.color[0].toUpperCase()}${top.value}` : 'empty'}`;
    });
    
    return `
剩余移动次数: ${state.movesLeft}
目标血量: ${state.targetHP}
${topCards.join('\n')}
`.trim();
}
