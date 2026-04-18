// 游戏配置
export const GameConfig = {
    TOTAL_MOVES: 10,
    DRAGON_START_HP: 30,
    DRAGON_RESIST_MIN: 1,
    DRAGON_RESIST_MAX: 5,
    RED_CARDS: [1, 2, 3, 4, 5],
    BLUE_CARDS: [1, 2, 3, 4, 5],
    PILE_COUNT: 4,
    CARDS_PER_PILE: 5
};

// 牌的颜色
export enum CardColor {
    Red = "red",
    Blue = "blue"
}

// 牌的数据结构
export interface Card {
    color: CardColor;
    value: number;
}

// 牌堆的数据结构
export interface CardPile {
    cards: Card[];  // 数组末尾是顶部
    revealCount: number; // 当前堆中可见牌数量（从顶部往下）
}

// 游戏状态
export interface GameState {
    piles: CardPile[];
    movesLeft: number;
    targetHP: number;
    dragonMagicResist: number;
    dragonPhysicalResist: number;
    gameOver: boolean;
    won: boolean;
}
