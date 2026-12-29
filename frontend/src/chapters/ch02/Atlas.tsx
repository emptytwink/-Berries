import { useState } from 'react'
import type { ChapterAtlasProps } from '../../chapter-ui'

export function VillaAtlas({game,busy,onEnter}:ChapterAtlasProps) {
  const [selected,setSelected]=useState(game.scene.id)
  const stop=game.map.find(s=>s.id===selected)
  return <section className="villa-atlas" aria-label="Маршрут по вилле">
    <div className="villa-atlas-route">
      {game.map.map((s,i)=><button key={s.id} type="button" className={s.id===selected?'selected':''}
        aria-pressed={s.id===selected} onClick={()=>setSelected(s.id)}>
        <span>{i+1}</span><b>{s.title}</b><small>{s.id===game.scene.id?'Сейчас здесь':s.visited?'Посещено':'Не посещено'}</small>
      </button>)}
    </div>
    <button className="game-action" disabled={busy||!stop?.available} onClick={()=>stop&&onEnter(stop.id)}>
      {stop?.available?'Перейти к месту':'Сначала дойди до места'}
    </button>
  </section>
}
