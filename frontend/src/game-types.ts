export type Rect = [number,number,number,number]
export type GameObject = {id:string;label:string;rect:Rect;kind:'inspect'|'pick'|'puzzle'|'talk'|'use'|'focus'|'travel';done:boolean;parent:string;focus_rect:Rect|null;focus_image?:string|null;portrait_focus_image?:string|null;portrait_rect?:Rect|null;view_rect?:Rect|null;portrait_view_rect?:Rect|null;landscape_hud?:boolean;portrait_hud?:boolean;show_found?:boolean;detail:boolean;destination:string;detail_text?:string;available:boolean;locked_hint:string;uses:string}
export type PlanCell = {x:number;y:number;edges:number[];label:string}
export type PlanPiece = {id:string;cells:PlanCell[]}
export type PlanData = {size:number;pieces:PlanPiece[];openings:number[][];labels:string[]}
export type GamePuzzle = {id:string;kind:string;title:string;prompt:string;options:string[];rows:string[];evidence?:string[];supporting_record?:boolean;testimony?:string;sources?:string[];questions?:{text:string;input?:'choice'|'number'|'time';options:string[]}[];code_length?:number;image?:string;image_rect?:Rect;plan?:PlanData;data?:Record<string,unknown>;brush?:{columns:number;rows:number;cleared:number[];complete:boolean;inscription?:string}}
export type GameActive = {id:string;type:'puzzle';puzzle:GamePuzzle} | {id:string;type:'talk';title:string;choices:{id:string;text:string}[]}
export type GameState = {
  chapter_route?:{number:number;slug?:string;title:string;locations:string;playable:boolean}[]
  chapter:{id:string;slug:string;number?:number;story:string;title:string;description:string};version:number;sandbox:boolean;started:boolean
  next_chapter?:{number:number;slug?:string;title:string;locations:string;playable:boolean}|null;finished?:boolean
  focus:string|null;waits:{id:string;title:string;ends_at:number}[]
  scene:{id:string;title:string;image:string;portrait_image?:string|null;frame?:Rect|null;portrait_frame?:Rect|null;objects:GameObject[];search:{id:string;text:string;found:boolean}[]}
  map:{id:string;title:string;available:boolean;visited:boolean}[]
  items:{id:string;name:string;description:string}[];notes:{id:string;text:string}[]
  tasks:{id:string;title:string;description:string;reward:number|null;optional:boolean;status:string}[];stars:number[];earned:number
  active:GameActive|null;ends_at:number|null;server_now:number;ready:boolean;departed:boolean
  guide:{id:string;goal:string;target:string|null;scene:string;back?:boolean;waiting:boolean;optional:boolean}|null
  tips:{id:string;text:string}[];learned:string[]
}
export type GameAction = {kind:'scene'|'interact'|'talk'|'solve'|'brush'|'hint'|'guide_hint'|'dismiss_tip'|'close'|'close_focus'|'depart';target?:string;item?:string;choice?:string;answer?:string|string[]}
export type GameResult = {game:GameState;message:string}
