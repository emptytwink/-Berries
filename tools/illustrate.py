"""Original, locally rendered vector illustrations for ЛавBerries."""
from pathlib import Path
out=Path(__file__).resolve().parents[1]/"frontend/public/art"
out.mkdir(parents=True,exist_ok=True)
defs='''<defs>
<linearGradient id="pink" x2=".8" y2="1"><stop stop-color="#ffbbce"/><stop offset="1" stop-color="#a63567"/></linearGradient>
<linearGradient id="gold" x2=".8" y2="1"><stop stop-color="#fff0b4"/><stop offset=".48" stop-color="#d5a657"/><stop offset="1" stop-color="#a36835"/></linearGradient>
<linearGradient id="plum" x2=".8" y2="1"><stop stop-color="#b58aad"/><stop offset="1" stop-color="#55304e"/></linearGradient>
<linearGradient id="cream" x2=".8" y2="1"><stop stop-color="#fff8e7"/><stop offset="1" stop-color="#e0bfae"/></linearGradient>
<linearGradient id="leaf" x2="1" y2="1"><stop stop-color="#a3ac82"/><stop offset="1" stop-color="#526d59"/></linearGradient>
</defs>'''
heart='<path d="M0 10 C-22 -8 -34 11 0 34 C34 11 22 -8 0 10Z" fill="url(#pink)" stroke="#a64770" stroke-width="1.5"/>'
def wrap(body,bg,view="0 0 320 230"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}">{defs}<rect width="100%" height="100%" fill="{bg}"/>{body}</svg>'
shadow='<ellipse cx="160" cy="193" rx="91" ry="13" fill="#61354d" opacity=".12"/>'
def save(name,body,bg):
    (out/(name+".svg")).write_text(wrap(shadow+body,bg),encoding="utf-8")
def box(x=0,y=0,s=1):
    return f'''<g transform="translate({x} {y}) scale({s})">
    <path d="M75 99 L162 75 250 102 161 132Z" fill="#f3a5bd"/>
    <path d="M75 99 L161 128 161 194 75 161Z" fill="url(#pink)"/>
    <path d="M161 128 L250 102 250 166 161 194Z" fill="#a7416c"/>
    <path d="M108 110 L127 116 127 181 108 174Z M196 118 L215 112 215 177 196 183Z" fill="url(#gold)"/>
    <path d="M67 89 L159 62 258 92 161 122Z" fill="#ffc4d4"/>
    <path d="M67 89 L161 119 161 137 67 106Z" fill="#ce6c94"/>
    <path d="M161 119 L258 92 258 110 161 137Z" fill="url(#pink)"/>
    <path d="M107 77 L128 71 224 101 204 107Z M139 68 L159 62 68 89 89 96Z" fill="url(#gold)"/>
    <path d="M159 76 C105 70 95 33 115 30 C133 27 153 57 159 76 C166 45 191 20 206 32 C226 51 185 72 159 76Z" fill="url(#gold)" stroke="#b37c42" stroke-width="2"/>
    <path d="M159 76 Q132 61 119 45 M159 76 Q184 55 198 42" fill="none" stroke="#996331" stroke-width="2"/>
    <ellipse cx="160" cy="76" rx="12" ry="9" fill="url(#gold)"/></g>'''
save("surprise",box(),"#f0d7e3")
save("coffee",'''<ellipse cx="160" cy="169" rx="89" ry="23" fill="url(#cream)" stroke="#d7aeb7" stroke-width="2"/>
<path d="M211 91 C259 80 258 139 211 137" fill="none" stroke="#c78491" stroke-width="13"/>
<path d="M89 87 Q96 164 116 170 Q158 188 204 164 Q219 128 221 87Z" fill="url(#pink)"/>
<ellipse cx="155" cy="88" rx="66" ry="23" fill="#fff1d8"/><ellipse cx="155" cy="89" rx="56" ry="17" fill="#75432e"/>
<path d="M155 100 C116 88 136 77 155 85 C176 73 191 89 155 100Z" fill="#f8d8ae"/>
<path d="M130 58 Q119 46 132 34 M164 57 Q151 43 165 27 M189 57 Q178 47 188 37" stroke="#b27c6d" stroke-width="3" fill="none" opacity=".65"/>''',"#f2dfd1")
save("massage",'''<path d="M64 158 Q65 130 99 128 L210 128 Q254 132 256 159 Q249 181 210 184 L99 184 Q65 181 64 158Z" fill="url(#cream)"/>
<ellipse cx="98" cy="155" rx="31" ry="27" fill="#e2bcb3"/><ellipse cx="98" cy="155" rx="19" ry="16" fill="#f9e3ce"/><path d="M98 155 q-10 -12 -16 0 q8 16 22 5" fill="none" stroke="#c1968c" stroke-width="3"/>
<path d="M125 131 Q132 111 150 114 L231 117 Q253 123 250 145 L150 151Z" fill="url(#pink)"/>
<ellipse cx="145" cy="133" rx="23" ry="20" fill="#d987a2"/><ellipse cx="145" cy="133" rx="12" ry="10" fill="#f5c2cf"/>
<g fill="url(#plum)" stroke="#69435e" stroke-width="1.5"><ellipse cx="99" cy="112" rx="24" ry="11"/><ellipse cx="100" cy="96" rx="18" ry="9"/><ellipse cx="100" cy="83" rx="12" ry="7"/></g>
<path d="M211 110 Q240 73 253 69 Q242 102 211 110 M225 96 Q208 65 211 58 Q232 75 225 96" fill="url(#leaf)"/>''',"#e9dbe9")
save("pizza",'''<ellipse cx="160" cy="131" rx="103" ry="65" fill="#a65c31"/><ellipse cx="160" cy="121" rx="103" ry="64" fill="url(#gold)"/>
<ellipse cx="160" cy="119" rx="89" ry="53" fill="#c76643"/><ellipse cx="160" cy="117" rx="82" ry="47" fill="#f3c878"/>
<g fill="#ad453e" stroke="#87392e" stroke-width="1.5"><ellipse cx="117" cy="102" rx="15" ry="10"/><ellipse cx="182" cy="91" rx="15" ry="9"/><ellipse cx="204" cy="128" rx="16" ry="11"/><ellipse cx="145" cy="143" rx="15" ry="10"/><ellipse cx="157" cy="112" rx="13" ry="9"/></g>
<g fill="url(#leaf)"><path d="M99 130 q-10 -18 13 -15 q6 14 -13 15"/><path d="M172 145 q-5 -19 20 -18 q0 16 -20 18"/><path d="M206 105 q-5 -15 13 -12 q4 10 -13 12"/></g>''',"#f3d9c4")
save("flowers",'''<g stroke="#667b5c" stroke-width="4" fill="none"><path d="M159 183 L111 65 M159 183 L157 48 M159 183 L202 66 M159 183 L225 93 M159 183 L90 92"/></g>
<g fill="url(#leaf)"><path d="M146 133 Q105 131 103 104 Q136 107 146 133"/><path d="M168 127 Q207 100 213 109 Q206 130 168 139"/></g>
<g transform="translate(0 0)">''' + ''.join(f'<g transform="translate({x} {y})"><g fill="url(#pink)" stroke="#ae5675" stroke-width="1"><ellipse rx="23" ry="14"/><ellipse rx="14" ry="23"/><ellipse rx="17" ry="16" transform="rotate(45)"/></g><circle r="8" fill="url(#gold)"/></g>' for x,y in [(109,70),(155,49),(201,65),(224,91),(90,93)])+'''</g>
<path d="M99 119 L157 194 219 120 170 140 151 139Z" fill="url(#cream)" opacity=".92"/><path d="M150 177 L169 178 165 190 151 190Z" fill="url(#gold)"/>''',"#f4dce4")
save("cinema",'''<path d="M76 90 L179 72 197 99 94 118Z" fill="url(#plum)"/><path d="M85 88 L100 84 116 105 101 110Z M121 81 L137 78 153 101 137 104Z M159 75 L175 72 190 95 175 99Z" fill="#f6dfc9"/>
<path d="M94 118 L198 99 202 158 105 176Z" fill="url(#plum)"/><path d="M107 131 L188 115 M109 143 L179 130 M111 154 L160 145" stroke="#d7b6cf" stroke-width="3"/>
<path d="M186 137 L247 137 237 191 197 191Z" fill="url(#pink)"/><path d="M198 140 L204 188 M217 140 L219 189 M235 140 L230 188" stroke="#fff0d4" stroke-width="7"/>
<g fill="#f8db96" stroke="#d6a858" stroke-width="1">''' + ''.join(f'<circle cx="{x}" cy="{y}" r="9"/>' for x,y in [(194,132),(209,126),(223,129),(237,131),(245,138),(205,139),(226,140)])+'</g>',"#e5dbe9")
save("spa",'''<path d="M64 162 Q160 126 256 162 L241 183 Q158 207 79 183Z" fill="url(#plum)"/>
<g fill="url(#cream)" stroke="#c6a9a0" stroke-width="1.5"><ellipse cx="110" cy="149" rx="39" ry="18"/><ellipse cx="119" cy="132" rx="28" ry="14"/><ellipse cx="123" cy="118" rx="18" ry="10"/></g>
<path d="M168 89 L200 89 200 151 Q184 164 168 151Z" fill="url(#gold)"/><ellipse cx="184" cy="89" rx="16" ry="7" fill="#fff1d3"/>
<path d="M184 85 Q170 72 184 58 Q196 74 184 85Z" fill="url(#gold)"/>
<path d="M199 145 Q231 106 250 107 Q239 136 199 145 M218 128 Q206 101 210 94 Q226 107 218 128" fill="url(#leaf)"/>''',"#e6d9e7")
save("letter",'''<g transform="rotate(-8 160 120)"><rect x="70" y="77" width="180" height="106" rx="8" fill="url(#cream)" stroke="#c99488" stroke-width="2"/>
<path d="M72 81 L160 139 249 81 M72 178 L131 129 M249 178 L187 129" fill="none" stroke="#c58e81" stroke-width="2"/>
<g transform="translate(160 109) scale(.8)">'''+heart+'''</g></g>''',"#f3d9e2")
save("morning",'''<path d="M71 135 Q83 89 132 100 L217 108 Q248 113 251 151 L239 181 80 181Z" fill="url(#cream)"/>
<path d="M72 145 Q105 126 148 140 Q197 159 247 136 L239 183 80 183Z" fill="url(#pink)"/>
<path d="M85 112 Q95 87 132 98 L155 117 Q120 132 85 112Z" fill="#f9e6db"/>
<path d="M150 156 Q170 165 190 164 M105 151 Q124 154 136 160" stroke="#c56c8d" fill="none" stroke-width="2"/>''',"#f3dfd8")
save("date",'''<path d="M74 155 L239 155 225 178 91 178Z" fill="url(#plum)"/><path d="M89 156 Q103 112 144 153 Q173 102 220 153Z" fill="url(#pink)"/>
<g transform="translate(126 72) scale(.8)">'''+heart+'''</g><g transform="translate(191 57) scale(.6)">'''+heart+'''</g>
<path d="M76 141 Q86 107 104 104 M232 143 Q239 116 251 111" stroke="#9e9a73" stroke-width="3" fill="none"/>''',"#f1d7de")
save("hug",'<g transform="translate(135 72) scale(2.3)">'+heart+'</g><g transform="translate(203 65) scale(.8)">'+heart+'</g>',"#f4dce4")
save("coin",'<circle cx="160" cy="116" r="64" fill="url(#gold)" stroke="#a56c36" stroke-width="4"/><circle cx="160" cy="116" r="51" fill="none" stroke="#fff0bc" stroke-width="3"/><g transform="translate(160 91) scale(1.35)">'+heart+'</g>',"#f4dfc5")

hero=box(46,-8,1.35)+'''<g fill="none" stroke="#e9b875" stroke-width="2" opacity=".85"><path d="M46 69 q-17 37 2 72 M41 91 q-21 -10 -23 -25 M43 113 q16 -18 19 -31 M389 101 q28 30 18 68 M405 135 q19 -12 23 -27"/></g>
<g fill="#efc68b"><path d="M55 41 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3Z M383 42 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3Z M368 206 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/></g>'''
(out/"hero.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 270">{defs}{hero}</svg>',encoding="utf-8")
