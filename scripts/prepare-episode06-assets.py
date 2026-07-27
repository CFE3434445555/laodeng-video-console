from collections import deque
from pathlib import Path
from PIL import Image

SRC = Path(r"D:\codex存档\老登学AI_第三季\第06集\素材")
DST = Path(__file__).resolve().parents[1] / "public" / "episode06"
DST.mkdir(parents=True, exist_ok=True)

FILES = {
    "background.png": "分层_空黑板背景.png",
    "person.png": "分层_人物_黑衣_透明.png",
    "steps.png": "台阶.jpeg",
    "title.png": "文字.jpeg",
    "item-project.png": "项目资料.jpeg",
    "item-tool.png": "做工具.jpeg",
    "item-skill.png": "建SKILL (2).jpeg",
    "item-workflow.png": "工作流.jpeg",
    "item-agents.png": "多agent (2).jpeg",
}


def remove_edge_white(src: Path, dst: Path) -> None:
    image = Image.open(src).convert("RGBA")
    px = image.load()
    w, h = image.size
    seen = bytearray(w * h)
    queue = deque()

    def white_enough(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return min(r, g, b) >= 222 and max(r, g, b) - min(r, g, b) <= 42

    for x in range(w):
        if white_enough(x, 0): queue.append((x, 0))
        if white_enough(x, h - 1): queue.append((x, h - 1))
    for y in range(h):
        if white_enough(0, y): queue.append((0, y))
        if white_enough(w - 1, y): queue.append((w - 1, y))

    while queue:
        x, y = queue.popleft()
        idx = y * w + x
        if seen[idx] or not white_enough(x, y):
            continue
        seen[idx] = 1
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        if x: queue.append((x - 1, y))
        if x + 1 < w: queue.append((x + 1, y))
        if y: queue.append((x, y - 1))
        if y + 1 < h: queue.append((x, y + 1))

    # Remove tiny disconnected JPEG artifacts/watermarks, while preserving the
    # largest subject component and all white details enclosed by that subject.
    alpha = image.getchannel("A")
    mask = alpha.point(lambda a: 255 if a > 0 else 0)
    bbox = mask.getbbox()
    if bbox:
        image = image.crop(bbox)
    image.save(dst)


def remove_white_global(src: Path, dst: Path) -> None:
    image = Image.open(src).convert("RGBA")
    data = []
    for r, g, b, _ in image.getdata():
        distance = 255 - min(r, g, b)
        alpha = max(0, min(255, int((distance - 7) * 10)))
        data.append((r, g, b, alpha))
    image.putdata(data)
    alpha = image.getchannel("A")
    w, h = image.size
    rows = [y for y in range(h) if sum(1 for x in range(w) if alpha.getpixel((x, y)) > 80) > 100]
    if rows:
        y0, y1 = max(0, min(rows) - 20), min(h, max(rows) + 21)
        cols = [x for x in range(w) if sum(1 for y in range(y0, y1) if alpha.getpixel((x, y)) > 80) > 16]
        if cols:
            image = image.crop((max(0, min(cols) - 20), y0, min(w, max(cols) + 21), y1))
    image.save(dst)


for output, source in FILES.items():
    src = SRC / source
    dst = DST / output
    if output == "title.png":
        remove_white_global(src, dst)
    elif output.startswith("item-") or output == "steps.png":
        remove_edge_white(src, dst)
    else:
        Image.open(src).save(dst)
    print(f"{output}: {Image.open(dst).size}")
