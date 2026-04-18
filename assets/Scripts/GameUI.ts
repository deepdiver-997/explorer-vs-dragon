import { _decorator, Component, Node, Label, Color, Vec3, Vec2, UIOpacity, Graphics, UITransform, input, Input } from 'cc';
import { Card, CardColor, GameState } from './GameData';
import {
    initGame,
    canMovePile,
    getVisibleCards,
    getTopMovableCards,
    movePileToPile,
    attackPickedCards,
    revealTopWhenIdle,
    rollDragonResistances,
} from './GameLogic';

const { ccclass } = _decorator;

@ccclass('GameUI')
export class GameUI extends Component {
    private cardWidth: number = 80;
    private cardHeight: number = 120;
    private hiddenCardSpacing: number = 10;
    private revealedFanOffsetX: number = 14;
    private revealedFanOffsetY: number = 24;

    private gameState: GameState | null = null;
    private pileNodes: Node[] = [];
    private pileCardNodes: Map<number, Node[]> = new Map();

    private dropZone: Node | null = null;
    private movesLabel: Label | null = null;
    private hpLabel: Label | null = null;
    private resultLabel: Label | null = null;
    private restartButton: Node | null = null;
    private magicResLabel: Label | null = null;
    private physicalResLabel: Label | null = null;

    private helpButton: Node | null = null;
    private helpModal: Node | null = null;
    private helpOverlayGraphics: Graphics | null = null;
    private helpPanelGraphics: Graphics | null = null;
    private helpCloseButtonGraphics: Graphics | null = null;

    private draggingPileIndex: number = -1;
    private dragPreviewNode: Node | null = null;
    private pickedSourcePileIndex: number = -1;
    private pickedCards: Card[] = [];

    private justPickedThisFrame: boolean = false;
    private blockPickThisFrame: boolean = false;

    private lastDragX: number = 0;
    private lastDragY: number = 0;

    private getCanvasNode(): Node | null {
        return this.node.parent;
    }

    private getCanvasLocalFromEvent(event: any): Vec3 | null {
        const canvasNode = this.getCanvasNode();
        if (!canvasNode) return null;
        const canvasTransform = canvasNode.getComponent(UITransform);
        if (!canvasTransform) return null;

        const uiPos = event?.getUILocation ? event.getUILocation() : event?.getLocation?.();
        if (!uiPos) return null;

        return canvasTransform.convertToNodeSpaceAR(new Vec3(uiPos.x, uiPos.y, 0));
    }

    private getWorldPointFromEvent(event: any): Vec2 | null {
        const uiPos = event?.getUILocation ? event.getUILocation() : event?.getLocation?.();
        if (!uiPos) return null;
        return new Vec2(uiPos.x, uiPos.y);
    }

    private getPileIndexByEvent(event: any): number {
        const worldPoint = this.getWorldPointFromEvent(event);
        if (!worldPoint) return -1;

        for (let i = 0; i < this.pileNodes.length; i++) {
            const tf = this.pileNodes[i].getComponent(UITransform);
            if (tf && tf.getBoundingBoxToWorld().contains(worldPoint)) {
                return i;
            }
        }

        let bestIndex = -1;
        let bestDistSq = Number.MAX_VALUE;
        for (let i = 0; i < this.pileNodes.length; i++) {
            const wp = this.pileNodes[i].worldPosition;
            const dx = worldPoint.x - wp.x;
            const dy = worldPoint.y - wp.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                bestIndex = i;
            }
        }

        return bestDistSq <= 260 * 260 ? bestIndex : -1;
    }

    private isDropZoneByEvent(event: any): boolean {
        if (!this.dropZone) return false;
        const worldPoint = this.getWorldPointFromEvent(event);
        if (!worldPoint) return false;

        const tf = this.dropZone.getComponent(UITransform);
        return tf ? tf.getBoundingBoxToWorld().contains(worldPoint) : false;
    }

    private bindGlobalEvents() {
        input.on(Input.EventType.MOUSE_DOWN, this.onGlobalPointerDown, this);
        input.on(Input.EventType.TOUCH_START, this.onGlobalPointerDown, this);
        input.on(Input.EventType.MOUSE_UP, this.onGlobalPointerUp, this);
        input.on(Input.EventType.TOUCH_END, this.onGlobalPointerUp, this);
        input.on(Input.EventType.MOUSE_MOVE, this.updateDrag, this);
        input.on(Input.EventType.TOUCH_MOVE, this.updateDrag, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.cancelDrag, this);
    }

    private unbindGlobalEvents() {
        input.off(Input.EventType.MOUSE_DOWN, this.onGlobalPointerDown, this);
        input.off(Input.EventType.TOUCH_START, this.onGlobalPointerDown, this);
        input.off(Input.EventType.MOUSE_UP, this.onGlobalPointerUp, this);
        input.off(Input.EventType.TOUCH_END, this.onGlobalPointerUp, this);
        input.off(Input.EventType.MOUSE_MOVE, this.updateDrag, this);
        input.off(Input.EventType.TOUCH_MOVE, this.updateDrag, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.cancelDrag, this);
    }

    private onGlobalPointerDown(event: any) {
        if (!this.gameState || this.gameState.gameOver) return;
        if (this.pickedSourcePileIndex < 0) return;
        if (this.justPickedThisFrame) return;

        if (this.isDropZoneByEvent(event)) {
            this.onDropZoneSelected(event);
            return;
        }

        const targetPileIndex = this.getPileIndexByEvent(event);
        if (targetPileIndex >= 0) {
            this.placePickedToPile(targetPileIndex);
            return;
        }

        const sourcePileIndex = this.pickedSourcePileIndex;
        this.cancelDrag();
        this.refreshRevealState();
        this.renderPile(sourcePileIndex);
    }

    private onGlobalPointerUp(event: any) {
        if (!this.gameState || this.gameState.gameOver) return;
        if (this.pickedSourcePileIndex < 0) return;
        if (this.justPickedThisFrame) return;

        if (this.isDropZoneByEvent(event)) {
            this.onDropZoneSelected(event);
            return;
        }

        const targetPileIndex = this.getPileIndexByEvent(event);
        if (targetPileIndex >= 0) {
            this.placePickedToPile(targetPileIndex);
        }
    }

    private ensureDropZoneVisual() {
        if (!this.dropZone) return;

        const tf = this.dropZone.getComponent(UITransform);
        if (tf) {
            tf.setContentSize(260, 140);
        }

        let graphics = this.dropZone.getComponent(Graphics);
        if (!graphics) {
            graphics = this.dropZone.addComponent(Graphics);
        }

        graphics.clear();
        graphics.lineWidth = 4;
        graphics.strokeColor = new Color(255, 210, 70, 255);
        graphics.fillColor = new Color(255, 210, 70, 32);
        graphics.roundRect(-130, -70, 260, 140, 16);
        graphics.fill();
        graphics.stroke();

        let zoneLabelNode = this.dropZone.getChildByName('ZoneLabel');
        if (!zoneLabelNode) {
            zoneLabelNode = new Node('ZoneLabel');
            const ltf = zoneLabelNode.addComponent(UITransform);
            ltf.setContentSize(240, 80);
            const label = zoneLabelNode.addComponent(Label);
            label.string = '拖到这里\n造成伤害';
            label.fontSize = 26;
            label.lineHeight = 30;
            label.color = new Color(255, 220, 120, 255);
            label.horizontalAlign = Label.HorizontalAlign.CENTER;
            label.verticalAlign = Label.VerticalAlign.CENTER;
            this.dropZone.addChild(zoneLabelNode);
        }
        zoneLabelNode.setPosition(0, 0, 0);

        this.dropZone.off(Node.EventType.TOUCH_START);
        this.dropZone.off(Node.EventType.MOUSE_DOWN);
        this.dropZone.on(Node.EventType.TOUCH_START, (event: any) => this.onDropZoneSelected(event), this);
        this.dropZone.on(Node.EventType.MOUSE_DOWN, (event: any) => this.onDropZoneSelected(event), this);
    }

    private ensureHelpUI(canvasNode: Node) {
        if (!this.helpButton) {
            this.helpButton = new Node('HelpButton');
            const tf = this.helpButton.addComponent(UITransform);
            tf.setContentSize(120, 42);

            const g = this.helpButton.addComponent(Graphics);
            g.lineWidth = 2;
            g.strokeColor = new Color(255, 214, 120, 255);
            g.fillColor = new Color(70, 48, 20, 220);
            g.roundRect(-60, -21, 120, 42, 10);
            g.fill();
            g.stroke();

            const textNode = new Node('HelpText');
            const textTf = textNode.addComponent(UITransform);
            textTf.setContentSize(110, 30);
            const text = textNode.addComponent(Label);
            text.string = '玩法说明';
            text.fontSize = 20;
            text.color = new Color(255, 235, 190, 255);
            text.horizontalAlign = Label.HorizontalAlign.CENTER;
            text.verticalAlign = Label.VerticalAlign.CENTER;
            this.helpButton.addChild(textNode);

            this.helpButton.setPosition(0, 300, 0);
            canvasNode.addChild(this.helpButton);
            this.helpButton.on(Node.EventType.TOUCH_END, () => this.showHelpModal(), this);
            this.helpButton.on(Node.EventType.MOUSE_UP, () => this.showHelpModal(), this);
        }

        if (!this.helpModal) {
            this.helpModal = new Node('HelpModal');
            const overlayTf = this.helpModal.addComponent(UITransform);
            overlayTf.setContentSize(1280, 720);
            const overlay = this.helpModal.addComponent(Graphics);
            this.helpOverlayGraphics = overlay;

            const panel = new Node('HelpPanel');
            const panelTf = panel.addComponent(UITransform);
            panelTf.setContentSize(560, 360);
            const panelG = panel.addComponent(Graphics);
            this.helpPanelGraphics = panelG;

            const titleNode = new Node('HelpTitle');
            const titleTf = titleNode.addComponent(UITransform);
            titleTf.setContentSize(520, 40);
            const title = titleNode.addComponent(Label);
            title.string = '玩法说明';
            title.fontSize = 30;
            title.color = new Color(255, 235, 180, 255);
            title.horizontalAlign = Label.HorizontalAlign.CENTER;
            title.verticalAlign = Label.VerticalAlign.CENTER;
            titleNode.setPosition(0, 132, 0);
            panel.addChild(titleNode);

            const bodyNode = new Node('HelpBody');
            const bodyTf = bodyNode.addComponent(UITransform);
            bodyTf.setContentSize(500, 210);
            const body = bodyNode.addComponent(Label);
            body.string = '你是探险家，深入巨龙巢穴寻找宝藏。\n蓝牌代表魔法攻击，红牌代表物理攻击。\n每回合巨龙魔抗/物抗会随机变化（1~5）。\n可移动牌可用于整理牌堆或打击巨龙。\n伤害 = 牌面总和 - 对应抗性。\n10次出手机会内击败巨龙，否则失败。';
            body.fontSize = 21;
            body.lineHeight = 30;
            body.color = new Color(240, 230, 210, 255);
            body.horizontalAlign = Label.HorizontalAlign.LEFT;
            body.verticalAlign = Label.VerticalAlign.TOP;
            bodyNode.setPosition(0, -4, 0);
            panel.addChild(bodyNode);

            const closeButton = new Node('HelpCloseButton');
            const closeTf = closeButton.addComponent(UITransform);
            closeTf.setContentSize(120, 38);
            const closeG = closeButton.addComponent(Graphics);
            this.helpCloseButtonGraphics = closeG;

            const closeTextNode = new Node('CloseText');
            const closeTextTf = closeTextNode.addComponent(UITransform);
            closeTextTf.setContentSize(110, 30);
            const closeText = closeTextNode.addComponent(Label);
            closeText.string = '关闭';
            closeText.fontSize = 20;
            closeText.color = new Color(255, 235, 190, 255);
            closeText.horizontalAlign = Label.HorizontalAlign.CENTER;
            closeText.verticalAlign = Label.VerticalAlign.CENTER;
            closeButton.addChild(closeTextNode);
            closeButton.setPosition(200, -130, 0);
            closeButton.on(Node.EventType.TOUCH_END, () => this.hideHelpModal(), this);
            closeButton.on(Node.EventType.MOUSE_UP, () => this.hideHelpModal(), this);
            panel.addChild(closeButton);

            this.helpModal.addChild(panel);
            this.helpModal.active = false;
            canvasNode.addChild(this.helpModal);
            this.helpModal.on(Node.EventType.TOUCH_START, () => this.hideHelpModal(), this);
            this.helpModal.on(Node.EventType.MOUSE_DOWN, () => this.hideHelpModal(), this);
        }

        this.redrawHelpModalVisuals();
    }

    private redrawHelpModalVisuals() {
        if (this.helpOverlayGraphics) {
            this.helpOverlayGraphics.clear();
            this.helpOverlayGraphics.fillColor = new Color(0, 0, 0, 150);
            this.helpOverlayGraphics.rect(-640, -360, 1280, 720);
            this.helpOverlayGraphics.fill();
        }

        if (this.helpPanelGraphics) {
            this.helpPanelGraphics.clear();
            this.helpPanelGraphics.lineWidth = 3;
            this.helpPanelGraphics.strokeColor = new Color(255, 209, 120, 255);
            this.helpPanelGraphics.fillColor = new Color(35, 24, 14, 245);
            this.helpPanelGraphics.roundRect(-280, -180, 560, 360, 18);
            this.helpPanelGraphics.fill();
            this.helpPanelGraphics.stroke();
        }

        if (this.helpCloseButtonGraphics) {
            this.helpCloseButtonGraphics.clear();
            this.helpCloseButtonGraphics.lineWidth = 2;
            this.helpCloseButtonGraphics.strokeColor = new Color(255, 214, 120, 255);
            this.helpCloseButtonGraphics.fillColor = new Color(100, 52, 26, 255);
            this.helpCloseButtonGraphics.roundRect(-60, -19, 120, 38, 10);
            this.helpCloseButtonGraphics.fill();
            this.helpCloseButtonGraphics.stroke();
        }
    }

    private showHelpModal() {
        if (this.helpModal) {
            this.redrawHelpModalVisuals();
            this.helpModal.active = true;
        }
    }

    private hideHelpModal() {
        if (this.helpModal) {
            this.helpModal.active = false;
        }
    }

    start() {
        this.initUI();
        this.startNewGame();
    }

    onDestroy() {
        this.unbindGlobalEvents();
    }

    initUI() {
        const canvasNode = this.getCanvasNode();
        if (!canvasNode) return;

        const uiNode = canvasNode.getChildByName('UI');
        if (uiNode) {
            this.movesLabel = uiNode.getChildByName('MovesLabel')?.getComponent(Label) || null;
            this.hpLabel = uiNode.getChildByName('HPLabel')?.getComponent(Label) || null;
            this.resultLabel = uiNode.getChildByName('ResultLabel')?.getComponent(Label) || null;
            this.restartButton = uiNode.getChildByName('RestartButton');

            if (this.restartButton) {
                this.restartButton.on('click', this.onRestartClick, this);
            }

            const magicNode = new Node('MagicResLabel');
            const magicTf = magicNode.addComponent(UITransform);
            magicTf.setContentSize(220, 40);
            this.magicResLabel = magicNode.addComponent(Label);
            this.magicResLabel.fontSize = 24;
            this.magicResLabel.color = new Color(90, 170, 255, 255);
            this.magicResLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            this.magicResLabel.verticalAlign = Label.VerticalAlign.CENTER;
            magicNode.setPosition(500, 20, 0);
            uiNode.addChild(magicNode);

            const physicalNode = new Node('PhysicalResLabel');
            const physicalTf = physicalNode.addComponent(UITransform);
            physicalTf.setContentSize(220, 40);
            this.physicalResLabel = physicalNode.addComponent(Label);
            this.physicalResLabel.fontSize = 24;
            this.physicalResLabel.color = new Color(255, 100, 100, 255);
            this.physicalResLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            this.physicalResLabel.verticalAlign = Label.VerticalAlign.CENTER;
            physicalNode.setPosition(500, -16, 0);
            uiNode.addChild(physicalNode);
        }

        const cardPiles = canvasNode.getChildByName('CardPiles');
        if (cardPiles) {
            this.pileNodes = cardPiles.children;
            for (let i = 0; i < this.pileNodes.length; i++) {
                this.pileCardNodes.set(i, []);
                this.setupPileInteraction(this.pileNodes[i], i);
            }
        }

        const dropZoneParent = canvasNode.getChildByName('DropZone');
        if (dropZoneParent) {
            this.dropZone = dropZoneParent.getChildByName('TargetZone');
            dropZoneParent.setPosition(500, -100, 0);
            this.ensureDropZoneVisual();
        }

        this.bindGlobalEvents();
        this.ensureHelpUI(canvasNode);
        this.setupUIPositions();
    }

    setupUIPositions() {
        const canvasNode = this.getCanvasNode();
        if (!canvasNode) return;

        const uiNode = canvasNode.getChildByName('UI');
        if (!uiNode) return;

        const movesNode = uiNode.getChildByName('MovesLabel');
        if (movesNode) movesNode.setPosition(-500, 280, 0);

        const hpNode = uiNode.getChildByName('HPLabel');
        if (hpNode) hpNode.setPosition(500, 280, 0);

        const resultNode = uiNode.getChildByName('ResultLabel');
        if (resultNode) resultNode.setPosition(0, 0, 0);

        const restartNode = uiNode.getChildByName('RestartButton');
        if (restartNode) restartNode.setPosition(0, -250, 0);
    }

    startNewGame() {
        this.clearAllCards();
        this.cancelDrag();
        this.gameState = initGame();
        this.refreshRevealState();
        this.renderAllPiles();
        this.updateUI();
    }

    clearAllCards() {
        for (const [, cards] of this.pileCardNodes) {
            for (const cardNode of cards) {
                cardNode.destroy();
            }
        }
        for (let i = 0; i < this.pileNodes.length; i++) {
            this.pileCardNodes.set(i, []);
        }
    }

    renderAllPiles() {
        if (!this.gameState) return;
        for (let i = 0; i < this.gameState.piles.length; i++) {
            this.renderPile(i);
        }
    }

    renderPile(pileIndex: number) {
        if (!this.gameState || pileIndex >= this.pileNodes.length) return;

        const pile = this.gameState.piles[pileIndex];
        const pileNode = this.pileNodes[pileIndex];
        const cardNodes = this.pileCardNodes.get(pileIndex) || [];

        const pileTransform = pileNode.getComponent(UITransform);
        if (pileTransform) {
            pileTransform.setContentSize(this.cardWidth + 90, this.cardHeight + 300);
        }

        for (const cardNode of cardNodes) {
            cardNode.destroy();
        }
        cardNodes.length = 0;

        const pileX = -360 + pileIndex * 240;
        const pileY = 140;
        pileNode.setPosition(pileX, pileY, 0);

        let visibleCards = getVisibleCards(pile);
        let effectiveRevealCount = pile.revealCount;
        if (this.pickedSourcePileIndex === pileIndex && this.pickedCards.length > 0) {
            const keptCount = Math.max(0, effectiveRevealCount - this.pickedCards.length);
            effectiveRevealCount = keptCount;
            visibleCards = visibleCards.slice(0, keptCount);
        }

        const hiddenCount = Math.max(0, pile.cards.length - effectiveRevealCount);

        this.drawPileSlot(pileNode);

        for (let i = 0; i < hiddenCount; i++) {
            const cardNode = this.createCardBackNode(pileIndex, i);
            cardNode.setPosition(0, -i * this.hiddenCardSpacing, 0);
            pileNode.addChild(cardNode);
            cardNodes.push(cardNode);
        }

        for (let i = 0; i < visibleCards.length; i++) {
            const card = visibleCards[i];
            const cardNode = this.createCardNode(card, pileIndex, i);
            cardNode.setPosition(
                i * this.revealedFanOffsetX,
                -(hiddenCount * this.hiddenCardSpacing + i * this.revealedFanOffsetY),
                0,
            );
            pileNode.addChild(cardNode);
            cardNodes.push(cardNode);
        }

        this.pileCardNodes.set(pileIndex, cardNodes);
    }

    createCardNode(card: Card, pileIndex: number, cardIndex: number, isPreview: boolean = false): Node {
        const node = new Node('Card_' + pileIndex + '_' + cardIndex);

        const transform = node.addComponent(UITransform) as any;
        transform.setContentSize(this.cardWidth, this.cardHeight);

        const opacity = node.addComponent(UIOpacity);
        opacity.opacity = isPreview ? 210 : 255;

        const graphics = node.addComponent(Graphics);
        const faceColor = card.color === CardColor.Red ? new Color(214, 64, 64, 255) : new Color(44, 122, 255, 255);
        graphics.lineWidth = 4;
        graphics.strokeColor = new Color(255, 255, 255, 255);
        graphics.fillColor = faceColor;
        graphics.clear();
        graphics.roundRect(-this.cardWidth / 2, -this.cardHeight / 2, this.cardWidth, this.cardHeight, 12);
        graphics.fill();
        graphics.stroke();

        const labelNode = new Node('ValueLabel');
        const labelTransform = labelNode.addComponent(UITransform) as any;
        labelTransform.setContentSize(30, 30);
        const label = labelNode.addComponent(Label);
        label.string = card.value.toString();
        label.fontSize = 24;
        label.color = Color.WHITE;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        labelNode.setPosition(-this.cardWidth / 2 + 18, this.cardHeight / 2 - 18, 0);
        node.addChild(labelNode);

        if (isPreview) {
            node.setScale(1.06, 1.06, 1);
        }

        return node;
    }

    createCardBackNode(pileIndex: number, cardIndex: number): Node {
        const node = new Node('CardBack_' + pileIndex + '_' + cardIndex);
        const transform = node.addComponent(UITransform) as any;
        transform.setContentSize(this.cardWidth, this.cardHeight);

        const graphics = node.addComponent(Graphics);
        graphics.lineWidth = 3;
        graphics.strokeColor = new Color(120, 130, 150, 255);
        graphics.fillColor = new Color(45, 52, 68, 255);
        graphics.clear();
        graphics.roundRect(-this.cardWidth / 2, -this.cardHeight / 2, this.cardWidth, this.cardHeight, 10);
        graphics.fill();
        graphics.stroke();

        const mark = new Node('BackMark');
        const markTf = mark.addComponent(UITransform) as any;
        markTf.setContentSize(this.cardWidth, 24);
        const markLabel = mark.addComponent(Label);
        markLabel.string = '###';
        markLabel.fontSize = 18;
        markLabel.color = new Color(170, 180, 200, 255);
        markLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        markLabel.verticalAlign = Label.VerticalAlign.CENTER;
        node.addChild(mark);

        return node;
    }

    drawPileSlot(pileNode: Node) {
        let slotNode = pileNode.getChildByName('PileSlot');
        if (!slotNode) {
            slotNode = new Node('PileSlot');
            const slotTf = slotNode.addComponent(UITransform) as any;
            slotTf.setContentSize(this.cardWidth + 18, this.cardHeight + 18);

            const g = slotNode.addComponent(Graphics);
            g.lineWidth = 2;
            g.strokeColor = new Color(100, 100, 100, 180);
            g.fillColor = new Color(100, 100, 100, 35);
            g.roundRect(-(this.cardWidth + 18) / 2, -(this.cardHeight + 18) / 2, this.cardWidth + 18, this.cardHeight + 18, 10);
            g.fill();
            g.stroke();

            pileNode.addChild(slotNode);
        }
        slotNode.setPosition(0, 0, 0);
    }

    setupPileInteraction(pileNode: Node, pileIndex: number) {
        pileNode.on(Node.EventType.TOUCH_START, (event: any) => {
            if (this.gameState?.gameOver) return;
            this.onPileSelected(pileIndex, event);
            event.propagationStopped = true;
        });

        pileNode.on(Node.EventType.MOUSE_DOWN, (event: any) => {
            if (this.gameState?.gameOver) return;
            this.onPileSelected(pileIndex, event);
            event.propagationStopped = true;
        });
    }

    onPileSelected(pileIndex: number, event: any) {
        if (!this.gameState || this.gameState.gameOver) return;

        if (this.pickedSourcePileIndex < 0) {
            if (this.blockPickThisFrame) return;
            const pile = this.gameState.piles[pileIndex];
            if (!canMovePile(pile)) return;
            this.startPick(pileIndex, event);
            return;
        }

        if (pileIndex === this.pickedSourcePileIndex) {
            if (this.justPickedThisFrame) return;
            this.cancelDrag();
            this.renderPile(pileIndex);
            return;
        }

        this.placePickedToPile(pileIndex);
    }

    startPick(pileIndex: number, event: any) {
        if (!this.gameState) return;
        const pile = this.gameState.piles[pileIndex];
        const movableCards = getTopMovableCards(pile);
        if (movableCards.length === 0) return;

        this.pickedSourcePileIndex = pileIndex;
        this.pickedCards = movableCards;
        this.draggingPileIndex = pileIndex;
        this.justPickedThisFrame = true;

        this.renderPile(pileIndex);

        const canvasNode = this.getCanvasNode();
        if (this.dragPreviewNode) {
            this.dragPreviewNode.destroy();
            this.dragPreviewNode = null;
        }

        this.dragPreviewNode = new Node('PickedPreview');
        if (canvasNode) {
            canvasNode.addChild(this.dragPreviewNode);
        } else {
            this.node.addChild(this.dragPreviewNode);
        }

        for (let i = 0; i < this.pickedCards.length; i++) {
            const card = this.pickedCards[i];
            const cardNode = this.createCardNode(card, pileIndex, i, true);
            cardNode.setPosition(0, -i * this.revealedFanOffsetY, 0);
            this.dragPreviewNode.addChild(cardNode);
        }

        const localPos = this.getCanvasLocalFromEvent(event);
        if (localPos) {
            this.dragPreviewNode.setPosition(localPos);
            this.lastDragX = localPos.x;
            this.lastDragY = localPos.y;
        }

        this.dragPreviewNode.active = true;

        this.scheduleOnce(() => {
            this.justPickedThisFrame = false;
        }, 0);
    }

    placePickedToPile(targetPileIndex: number) {
        if (!this.gameState || this.pickedSourcePileIndex < 0) return;

        const sourcePileIndex = this.pickedSourcePileIndex;
        movePileToPile(this.gameState, sourcePileIndex, targetPileIndex);

        this.cancelDrag();
        this.blockPickThisFrame = true;
        this.scheduleOnce(() => {
            this.blockPickThisFrame = false;
        }, 0);

        this.refreshRevealState();
        this.renderPile(sourcePileIndex);
        this.renderPile(targetPileIndex);
        this.updateUI();
    }

    onDropZoneSelected(event: any) {
        if (!this.gameState || this.pickedSourcePileIndex < 0) return;

        const sourcePileIndex = this.pickedSourcePileIndex;
        const pickedCount = this.pickedCards.length;
        const result = attackPickedCards(this.gameState, sourcePileIndex, pickedCount);

        this.cancelDrag();
        this.blockPickThisFrame = true;
        this.scheduleOnce(() => {
            this.blockPickThisFrame = false;
        }, 0);

        if (result.success && !this.gameState.gameOver) {
            rollDragonResistances(this.gameState);
        }

        this.refreshRevealState();
        this.renderPile(sourcePileIndex);
        this.updateUI();

        event.propagationStopped = true;
    }

    cancelDrag() {
        if (this.dragPreviewNode) {
            this.dragPreviewNode.destroy();
            this.dragPreviewNode = null;
        }
        this.draggingPileIndex = -1;
        this.pickedSourcePileIndex = -1;
        this.pickedCards = [];
        this.justPickedThisFrame = false;
    }

    refreshRevealState() {
        if (!this.gameState) return;
        if (this.pickedSourcePileIndex >= 0) return;
        revealTopWhenIdle(this.gameState);
    }

    updateDrag(event: any) {
        if (this.draggingPileIndex < 0 || !this.dragPreviewNode) return;

        const localPos = this.getCanvasLocalFromEvent(event);
        if (!localPos) return;

        const dx = localPos.x - this.lastDragX;
        const dy = localPos.y - this.lastDragY;
        if (dx * dx + dy * dy < 4) return;

        this.dragPreviewNode.setPosition(localPos);
        this.lastDragX = localPos.x;
        this.lastDragY = localPos.y;
    }

    updateUI() {
        if (!this.gameState) return;

        if (this.movesLabel) {
            this.movesLabel.string = `剩余出手机会: ${this.gameState.movesLeft}`;
        }

        if (this.hpLabel) {
            this.hpLabel.string = `巨龙血量: ${this.gameState.targetHP}`;
            this.hpLabel.color = this.gameState.targetHP <= 12 ? Color.RED : new Color(255, 235, 220, 255);
        }

        if (this.magicResLabel) {
            this.magicResLabel.string = `魔抗: ${this.gameState.dragonMagicResist}`;
        }

        if (this.physicalResLabel) {
            this.physicalResLabel.string = `物抗: ${this.gameState.dragonPhysicalResist}`;
        }

        if (this.resultLabel) {
            if (this.gameState.gameOver) {
                this.resultLabel.string = this.gameState.won ? '击败巨龙!' : '巨龙苏醒，失败';
                this.resultLabel.color = this.gameState.won ? new Color(120, 255, 160, 255) : new Color(255, 90, 90, 255);
            } else {
                this.resultLabel.string = '在巨龙苏醒前击败它';
                this.resultLabel.color = new Color(255, 230, 180, 255);
            }
        }
    }

    onRestartClick() {
        this.startNewGame();
    }
}
