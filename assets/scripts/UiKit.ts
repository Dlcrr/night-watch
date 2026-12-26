import { Color, Graphics, Label, Layers, Node, Sprite, SpriteFrame, TTFFont, UITransform } from 'cc';

export interface UIFontSet {
    bold: TTFFont | null;
    semi: TTFFont | null;
    medium: TTFFont | null;
    cjk: TTFFont | null;
}

export const UI_FONTS: UIFontSet = { bold: null, semi: null, medium: null, cjk: null };

export function setUIFonts(fonts: UIFontSet): void {
    UI_FONTS.bold = fonts.bold;
    UI_FONTS.semi = fonts.semi;
    UI_FONTS.medium = fonts.medium;
    UI_FONTS.cjk = fonts.cjk;
}

export function hex(code: string, alpha = 255): Color {
    const s = code.replace('#', '');
    const r = parseInt(s.substring(0, 2), 16);
    const g = parseInt(s.substring(2, 4), 16);
    const b = parseInt(s.substring(4, 6), 16);
    return new Color(r, g, b, alpha);
}

export function rgba(r: number, g: number, b: number, a = 1): Color {
    return new Color(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255), Math.round(a * 255));
}

export function uiNode(name: string, parent: Node, w = 0, h = 0, x = 0, y = 0): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    parent.addChild(n);
    const ui = n.addComponent(UITransform);
    ui.setContentSize(w, h);
    n.setPosition(x, y, 0);
    return n;
}

export function makeSpriteFrame(texture: any): SpriteFrame {
    const sf = new SpriteFrame();
    sf.texture = texture;
    return sf;
}

export function addSprite(parent: Node, name: string, frame: SpriteFrame | null, x: number, y: number, w: number, h: number, color?: Color): Sprite {
    const n = uiNode(name, parent, w, h, x, y);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.type = Sprite.Type.SIMPLE;
    if (frame) sp.spriteFrame = frame;
    if (color) sp.color = color;
    return sp;
}

export interface LabelOpts {
    font?: 'bold' | 'semi' | 'med' | 'cjk' | 'sys';
    align?: 'left' | 'center' | 'right';
    width?: number;
    height?: number;
    lineHeight?: number;
    wrap?: boolean;
    shrink?: boolean;
}

export function addLabel(parent: Node, name: string, text: string, x: number, y: number, size: number, color: Color, opts: LabelOpts = {}): Label {
    const width = opts.width ?? 0;
    const height = opts.height ?? Math.ceil(size * 1.26);
    const n = uiNode(name, parent, width || 10, height, x, y);
    const label = n.addComponent(Label);
    const fontKey = opts.font ?? 'cjk';
    let ttf: TTFFont | null = null;
    if (fontKey === 'bold') ttf = UI_FONTS.bold;
    else if (fontKey === 'semi') ttf = UI_FONTS.semi;
    else if (fontKey === 'med') ttf = UI_FONTS.medium;
    else if (fontKey === 'cjk') ttf = UI_FONTS.cjk;
    if (ttf) {
        label.useSystemFont = false;
        label.font = ttf;
    } else {
        label.useSystemFont = true;
        label.fontFamily = fontKey === 'sys' ? (UI_FONTS.cjk ? 'Arial' : 'Microsoft YaHei') : 'Arial';
    }
    label.fontSize = size;
    label.lineHeight = opts.lineHeight ?? Math.ceil(size * 1.14);
    label.color = color;
    if (opts.wrap) {
        label.enableWrapText = true;
        label.overflow = Label.Overflow.CLAMP;
    } else if (width > 0) {
        label.overflow = opts.shrink ? Label.Overflow.SHRINK : Label.Overflow.CLAMP;
    } else {
        label.overflow = Label.Overflow.NONE;
    }
    if (width > 0) {
        n.getComponent(UITransform)!.setContentSize(width, height);
    }
    label.horizontalAlign = opts.align === 'left' ? Label.HorizontalAlign.LEFT : opts.align === 'right' ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.string = text;
    return label;
}

export function addGraphics(parent: Node, name: string, w = 0, h = 0, x = 0, y = 0): Graphics {
    const n = uiNode(name, parent, w, h, x, y);
    return n.addComponent(Graphics);
}

export type Cuts = number | [number, number, number, number];

/** Build a chamfered rectangle path. x/y is the bottom-left corner. cuts = top-left, top-right, bottom-right, bottom-left */
export function chamferPath(g: Graphics, x: number, y: number, w: number, h: number, cuts: Cuts): void {
    const c: [number, number, number, number] = typeof cuts === 'number' ? [cuts, cuts, cuts, cuts] : cuts;
    const [tl, tr, br, bl] = c;
    g.moveTo(x + tl, y + h);
    g.lineTo(x + w - tr, y + h);
    if (tr > 0) g.lineTo(x + w, y + h - tr);
    g.lineTo(x + w, y + br);
    if (br > 0) g.lineTo(x + w - br, y);
    g.lineTo(x + bl, y);
    if (bl > 0) g.lineTo(x, y + bl);
    g.lineTo(x, y + h - tl);
    g.close();
}

export function drawChamfer(g: Graphics, x: number, y: number, w: number, h: number, cuts: Cuts, fill: Color, stroke?: Color, lineWidth = 2): void {
    chamferPath(g, x, y, w, h, cuts);
    g.fillColor = fill;
    g.fill();
    if (stroke) {
        chamferPath(g, x, y, w, h, cuts);
        g.strokeColor = stroke;
        g.lineWidth = lineWidth;
        g.stroke();
    }
}

export function addPanel(parent: Node, name: string, x: number, y: number, w: number, h: number, fill: Color, stroke?: Color, cuts: Cuts = 16, lineWidth = 2): Graphics {
    const g = addGraphics(parent, name, w, h, x, y);
    drawChamfer(g, -w / 2, -h / 2, w, h, cuts, fill, stroke, lineWidth);
    return g;
}

export function drawBar(g: Graphics, x: number, y: number, w: number, h: number, ratio: number, fill: Color, bg: Color, border?: Color, segments = 0): void {
    const cut = Math.min(5, h * 0.42);
    drawChamfer(g, x - 2, y - 2, w + 4, h + 4, cut + 1, bg, border, 1.5);
    const r = Math.max(0, Math.min(1, ratio));
    if (r > 0.004) {
        const fw = Math.max(h * 0.55, w * r);
        drawChamfer(g, x, y, Math.min(w, fw), h, cut, fill);
        // hot highlight line
        g.fillColor = new Color(255, 255, 255, 72);
        g.rect(x + cut, y + h - Math.max(2, h * 0.24), Math.max(1, Math.min(w, fw) - cut * 2), Math.max(2, h * 0.22));
        g.fill();
    }
    if (segments > 1) {
        g.strokeColor = new Color(4, 10, 14, 165);
        g.lineWidth = 2;
        for (let i = 1; i < segments; i++) {
            const sx = x + (w * i) / segments;
            g.moveTo(sx, y);
            g.lineTo(sx, y + h);
            g.stroke();
        }
    }
}

export function drawHexagon(g: Graphics, cx: number, cy: number, radius: number, rotationDeg = 0): void {
    const rot = (rotationDeg * Math.PI) / 180;
    for (let i = 0; i < 6; i++) {
        const a = rot + (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
    }
    g.close();
}

export function drawDiamond(g: Graphics, cx: number, cy: number, rx: number, ry: number): void {
    g.moveTo(cx, cy + ry);
    g.lineTo(cx + rx, cy);
    g.lineTo(cx, cy - ry);
    g.lineTo(cx - rx, cy);
    g.close();
}
