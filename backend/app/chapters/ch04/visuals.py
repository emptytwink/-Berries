"""Координаты объектов на отдельных композициях архива."""
from .module import CHAPTER, s, travel

# Руссо принимает посетителя у стойки после сравнения документов.
scenes = {s.id: s for s in CHAPTER.chapter.scenes}
table = scenes["ch04-table"]
desk = scenes["ch04-desk"]
for name in ("ch04-discuss", "ch04-copy"):
    item = next(o for o in table.objects if o.id == name)
    table.objects.remove(item)
    desk.objects.append(item)

cabinets = scenes["ch04-cabinets"]
card = next(o for o in cabinets.objects if o.id == "ch04-card")
cabinets.objects.remove(card)
cabinets.objects.append(travel("ch04-open-drawer", "Открыть найденный ящик",
                               (.73,.46,.08,.10), "ch04-open-cabinet", ["p:ch04-index"]))
CHAPTER.chapter.scenes.append(s("ch04-open-cabinet", "Открытый ящик", "cabinets", [
    card, travel("ch04-close-drawer", "К шкафам", (.01,.74,.15,.22), "ch04-cabinets"),
], ["p:ch04-index"]))

landscape = {
    "ch04-entrance": {"ch04-case": (.82,.36,.13,.14), "ch04-enter": (.46,.16,.28,.59)},
    "ch04-desk": {"ch04-russo": (.32,.54,.25,.13), "ch04-desk-room": (.80,.16,.16,.31),
                  "ch04-desk-back": (.02,.15,.12,.24), "ch04-discuss": (.31,.10,.26,.40),
                  "ch04-copy": (.48,.60,.21,.17)},
    "ch04-room": {"ch04-room-table": (.29,.65,.43,.27), "ch04-room-desk": (.78,.16,.17,.27),
                  "ch04-room-cabinets": (.03,.12,.20,.40)},
    "ch04-table": {"ch04-read": (.12,.44,.33,.40), "ch04-compare": (.47,.50,.31,.33),
                   "ch04-table-room": (.01,.80,.16,.18)},
    "ch04-cabinets": {"ch04-drawer": (.73,.46,.08,.10), "ch04-open-drawer": (.73,.46,.08,.10),
                      "ch04-cabinets-room": (.01,.74,.15,.22)},
}
portrait = {
    "ch04-entrance": {"ch04-case": (.22,.73,.12,.08), "ch04-enter": (.24,.22,.52,.52)},
    "ch04-desk": {"ch04-russo": (.24,.55,.44,.12), "ch04-desk-room": (.77,.16,.19,.30),
                  "ch04-desk-back": (.02,.15,.12,.24), "ch04-discuss": (.20,.18,.58,.34),
                  "ch04-copy": (.43,.65,.43,.17)},
    "ch04-room": {"ch04-room-table": (.16,.64,.67,.23), "ch04-room-desk": (.78,.16,.17,.27),
                  "ch04-room-cabinets": (.03,.12,.20,.40)},
    "ch04-table": {"ch04-read": (.06,.30,.45,.34), "ch04-compare": (.50,.37,.45,.35),
                   "ch04-table-room": (.01,.80,.16,.18)},
    "ch04-cabinets": {"ch04-drawer": (.62,.42,.10,.07), "ch04-open-drawer": (.62,.42,.10,.07),
                      "ch04-cabinets-room": (.01,.74,.15,.22)},
}
landscape["ch04-open-cabinet"] = {"ch04-card": (.79,.41,.06,.05)}
portrait["ch04-open-cabinet"] = {"ch04-card": (.73,.38,.14,.05)}
names = {"ch04-entrance":"entrance","ch04-desk":"desk","ch04-room":"room",
         "ch04-table":"table","ch04-cabinets":"cabinets-closed","ch04-open-cabinet":"cabinets"}
for scene_id, name in names.items():
    CHAPTER.visuals[scene_id] = {
        "source_image": "/chapters/ch04/" + name + ".webp",
        "portrait": "/chapters/ch04/" + name + "-portrait.webp",
        "landscape_rects": landscape[scene_id], "portrait_rects": portrait[scene_id],
        "landscape_hud": {"ch04-desk-back", "ch04-desk-room", "ch04-room-desk", "ch04-table-room", "ch04-cabinets-room", "ch04-close-drawer"},
        "portrait_hud": {"ch04-desk-back", "ch04-desk-room", "ch04-room-desk", "ch04-table-room", "ch04-cabinets-room", "ch04-close-drawer"},
    }







