import { _decorator, Component, Node, Sprite, Label, Color, Vec3 } from 'cc';
import { Card, CardColor } from './GameData';

const { ccclass, property } = _decorator;

@ccclass('CardView')
export class CardView extends Component {
    private card: Card | null = null;
    private cardSprite: Sprite | null = null;
    private valueLabel: Label | null = null;

    start() {
        this.cardSprite = this.getComponent(Sprite);
        const labelNode = this.node.getChildByName('ValueLabel');
        if (labelNode) {
            this.valueLabel = labelNode.getComponent(Label);
        }
    }

    setCard(card: Card) {
        this.card = card;
        this.updateDisplay();
    }

    getCard(): Card | null {
        return this.card;
    }

    updateDisplay() {
        if (!this.card) return;

        // 设置颜色
        if (this.cardSprite) {
            this.cardSprite.color = this.card.color === CardColor.Red ? Color.RED : new Color(0, 128, 255, 255);
        }

        // 设置数值
        if (this.valueLabel) {
            this.valueLabel.string = this.card.value.toString();
        }
    }

    setFaceUp(faceUp: boolean) {
        this.node.active = faceUp;
    }
}
