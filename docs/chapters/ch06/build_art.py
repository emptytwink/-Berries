"""Rebuild the SVG compositions from the chapter's generated WebP illustrations."""
from pathlib import Path
import base64

OUT = Path(__file__).resolve().parents[3] / "frontend/public/chapters/ch06"


def image(name, x, y, w, h):
    data = base64.b64encode((OUT / (name + ".webp")).read_bytes()).decode()
    return (f'<image href="data:image/webp;base64,{data}" x="{x}" y="{y}" '
            f'width="{w}" height="{h}" preserveAspectRatio="none"/>')


def svg(name, w, h, body, defs=""):
    (OUT / (name + ".svg")).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
        f'viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>', encoding="utf-8")


for base, name, size, box, paper in [
    ("gallery-base", "gallery", (1536,1024), (559,110,469,320), (919,532)),
    ("gallery-portrait-base", "gallery-portrait", (1024,1536), (317,317,477,314), (664,849)),
]:
    x,y,w,h = box
    px,py = paper
    book = ( '<g transform="translate(710 526)"><path d="M0 10 Q44 -5 89 6 Q133 -5 178 10 L178 48 H0 Z" fill="#cbb489" stroke="#67472d" stroke-width="3"/>'
             '<path d="M89 6 V48 M10 19 H79 M10 27 H79 M99 19 H168 M99 27 H168" stroke="#9e865e"/></g>'
             if name=="gallery" else
             '<g transform="translate(348 845)"><path d="M0 10 Q80 -5 160 6 Q240 -5 320 10 L320 48 H0 Z" fill="#cbb489" stroke="#67472d" stroke-width="3"/>'
             '<path d="M160 6 V48 M15 19 H145 M15 27 H145 M175 19 H305 M175 27 H305" stroke="#9e865e"/></g>')
    book = book.replace("#cbb489","url(#paper)")
    svg(name, *size, image(base,0,0,*size) + image("bay-a",x,y,w,h) + book +
        f'<g transform="translate({px} {py}) rotate(4)">'
        '<path d="M0 0 H54 V26 H0 Z" fill="#c6ad85" stroke="#725737"/>'
        '<path d="M5 5 H49 V21 H5 Z" fill="#9c8b73"/></g>',
        '<linearGradient id="paper" x2="0" y2="1"><stop stop-color="#f0ddba"/>'
        '<stop offset=".65" stop-color="#c5a77c"/><stop offset="1" stop-color="#94734e"/></linearGradient>')

svg("entrance-scene",1024,1536,image("entrance",0,0,1024,1536) +
    '<g transform="translate(820 864) rotate(9)">'
    '<path d="M0 0 H151 V72 H0 Z" fill="#6b4028" stroke="#33251a" stroke-width="4"/>'
    '<path d="M5 3 H146 V64 H5 Z" fill="#dfc99e"/><path d="M74 3 V65" stroke="#a28a66" stroke-width="3"/>'
    '<path d="M12 17 H65 M12 27 H65 M12 37 H65 M82 17 H138 M82 27 H138 M82 37 H138" stroke="#ac9874"/></g>')
plate = ('<rect x="712" y="841" width="128" height="39" rx="8" fill="#ad7936" stroke="#69451e" stroke-width="2"/>'
         '<text x="776" y="867" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" '
         'font-size="21" fill="#332419">Л-28-14</text>')
svg("reverse",1536,1024,image("reverse-base",0,0,1536,1024)+plate)
svg("reverse-portrait",1024,1536,
    '<rect width="1024" height="1536" fill="url(#wood)"/>'
    '<g transform="translate(0 420) scale(.6666667)">'+image("reverse-base",0,0,1536,1024)+plate+'</g>',
    '<linearGradient id="wood" x2="1" y2="1"><stop stop-color="#211712"/>'
    '<stop offset=".5" stop-color="#684028"/><stop offset="1" stop-color="#241910"/></linearGradient>')
gray = ('<filter id="sepia"><feColorMatrix type="saturate" values="0"/>'
        '<feComponentTransfer><feFuncR type="linear" slope="1.05" intercept=".06"/>'
        '<feFuncG type="linear" slope=".95" intercept=".04"/>'
        '<feFuncB type="linear" slope=".78" intercept=".02"/></feComponentTransfer></filter>')
old = ('<g filter="url(#sepia)">'+image("frame-base",0,0,600,480)+
       '<rect x="44" y="58" width="512" height="364" fill="#c6b99f" stroke="#76674e" stroke-width="2"/>'+
       image("bay-a",45,70,510,340)+'</g>'
       '<rect x="218" y="440" width="166" height="27" rx="3" fill="#baa584" stroke="#5d503e"/>'
       '<text x="301" y="460" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" '
       'font-size="19" fill="#392f24">Л-28-14</text>')
svg("old-photo",600,480,old,gray)
svg("table",1024,1536,image("table-base",0,0,1024,1536)+
    '<g transform="translate(581 1093) rotate(15)">'
    '<rect x="-7" y="-7" width="382" height="305" fill="#dfc9a5" stroke="#745c43" stroke-width="3"/>'
    '<svg width="368" height="291" viewBox="0 0 600 480" preserveAspectRatio="none">'+old+'</svg></g>'
    '<g transform="translate(40 1260) rotate(-8)"><rect width="226" height="160" fill="#dfcba6" stroke="#8f7752"/>'
    '<text x="113" y="30" text-anchor="middle" font-family="Georgia,serif" font-size="21" fill="#493822">Сверка</text>'
    '<path d="M18 48 H208 M18 68 H208 M18 88 H208 M18 108 H208 M18 128 H208" stroke="#aa9269"/></g>',gray)
svg("workshop",1024,1536,image("workshop-base",0,0,1024,1536)+
    '<g transform="translate(299 969) rotate(-12)">'
    '<path d="M-3 5 H269 V155 H-3 Z" fill="#302218" opacity=".65"/>'
    '<path d="M0 0 Q130 -5 265 0 L265 151 Q120 147 0 151 Z" fill="#69432b" stroke="#2d2018" stroke-width="3"/>'
    '<path d="M7 5 Q130 0 258 5 L258 141 Q130 137 7 141 Z" fill="url(#sheet)"/>'
    '<text x="132" y="28" text-anchor="middle" font-family="Georgia,serif" font-size="18" fill="#463525">Журнал работ</text>'
    '<path d="M20 43 H244 M20 63 H244 M20 83 H244 M20 103 H244 M20 123 H244" stroke="#a38d69" stroke-width="1"/></g>',
    '<linearGradient id="sheet" x2="0" y2="1"><stop stop-color="#ead8b4"/>'
    '<stop offset=".6" stop-color="#d8bf96"/><stop offset="1" stop-color="#b99b71"/></linearGradient>')
