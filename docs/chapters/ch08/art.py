"""Создаёт иллюстрации главы из знакомых сцен и накладывает документы."""
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "frontend/public/chapters/ch08"
OUT.mkdir(parents=True, exist_ok=True)
PUBLIC = ROOT / "frontend/public"

def font(size, bold=False):
    path = Path("C:/Windows/Fonts") / ("georgiab.ttf" if bold else "georgia.ttf")
    return ImageFont.truetype(str(path), size) if path.exists() else ImageFont.load_default()

archive = Image.open(OUT/"archive-base.webp").convert("RGB")
desk = Image.open(OUT/"desk-base.webp").convert("RGB")
bases = {
    "hotel": Image.open(PUBLIC/"game-hotel.webp").convert("RGB"),
    "counter": Image.open(PUBLIC/"game-hotel.webp").convert("RGB"),
    "archive": archive,
    "office": Image.open(PUBLIC/"game-room.webp").convert("RGB"),
    "desk": desk,
    "gallery": Image.open(PUBLIC/"game-villa-gallery-v2.webp").convert("RGB"),
}
portraits = {
    "hotel": Image.open(PUBLIC/"game-hotel-portrait-v1.webp").convert("RGB"),
    "counter": Image.open(PUBLIC/"game-hotel-counter-portrait-v1.webp").convert("RGB"),
    "gallery": Image.open(PUBLIC/"game-villa-gallery-portrait-v2.webp").convert("RGB"),
}
labels = {
    "hotel": [(0.30,.54,"Записка инспектора")],
    "counter": [(.08,.21,"Лоран"),(.08,.39,"Журнал"),(.55,.39,"Красный конверт"),(.08,.57,"Бирка"),
                (.55,.57,"Объяснение Рено"),(.08,.75,"Запись о купе"),(.55,.75,"Просьба Верне")],
    "archive": [(.08,.21,"Руссо"),(.08,.39,"Опись 1928"),(.55,.39,"Квитанция 1931"),(.08,.57,"Письмо Леклер"),
                (.55,.57,"Лист сделки"),(.08,.75,"Каталог"),(.55,.75,"Счёт за раму")],
    "office": [(.08,.39,"Заявление"),(.55,.39,"Морель"),(.08,.57,"Журнал подготовки"),
               (.55,.57,"План виллы"),(.08,.75,"Садовник"),(.55,.75,"Передать папку")],
    "gallery": [(.08,.39,"Записка Верне"),(.55,.39,"Клара"),(.08,.57,"План коридора"),
                (.55,.57,"Слова Делорма")],
    "desk": [(.08,.39,"Мотив"),(.55,.39,"Возможность"),(.08,.57,"Встреча"),
             (.55,.57,"Происхождение"),(.08,.75,"Псевдоним"),(.55,.75,"Путь конверта"),
             (.08,.21,"Письмо редактору"),(.55,.21,"Проверить папку")],
}

def paper(im, x, y, title, scene):
    w, h = im.size
    area_w, area_h = int(w*(.38 if scene=="hotel" else .36)), int(h*(.16 if scene=="hotel" else .13))
    pw, ph = int(area_w*.78), int(area_h*.80)
    panel = Image.new("RGBA",(pw+24,ph+24))
    d = ImageDraw.Draw(panel)
    d.rectangle((8,9,pw+10,ph+11),fill=(22,13,7,100))
    d.rectangle((4,4,pw+6,ph+6),fill="#d5bc91",outline="#8b6943",width=1)
    for yy in range(5,ph+5):
        t = (yy-5)/max(1,ph)
        d.line((5,yy,pw+5,yy),fill=(int(239-12*t),int(222-17*t),int(188-20*t),255))
    d.rectangle((9,9,pw,ph),outline="#b99c6e",width=1)
    size=max(9,min(int(pw/17),int(ph/4.5)))
    f=font(size,True)
    while d.textlength(title,font=f)>pw-20 and size>8:
        size-=1;f=font(size,True)
    d.text((pw/2+5,10),title,font=f,anchor="ma",fill="#463122")
    for frac in (.50,.63,.76):
        yy=int(ph*frac)
        d.line((16,yy,int(pw*.67),yy),fill="#b49b75",width=1)
    r=max(3,int(ph*.13)); cx=int(pw*.84);cy=int(ph*.69)
    d.ellipse((cx-r,cy-r,cx+r,cy+r),outline="#80553d",width=2)
    d.ellipse((cx-r+3,cy-r+3,cx+r-3,cy+r-3),outline="#a27957",width=1)
    angle = -2 if x < .5 else 2
    panel=panel.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    im.alpha_composite(panel,(int(w*x+(area_w-pw)/2)-10,int(h*y+(area_h-ph)/2)-10))

for name, base in bases.items():
    for portrait in (False,True):
        size=(800,1200) if portrait else (1440,900)
        source=portraits.get(name,base) if portrait else base
        im=ImageOps.fit(source,size,method=Image.Resampling.LANCZOS,centering=(.5,.48)).convert("RGBA")
        for x,y,title in labels[name]: paper(im,x,y,title,name)
        filename=name+("-portrait" if portrait else "")+".webp"
        im.convert("RGB").save(OUT/filename,quality=88,method=6)
