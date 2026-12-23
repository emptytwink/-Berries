export type Rect = [number,number,number,number]
export type GameObject = {id:string;label:string;rect:Rect;kind:'inspect'|'pick'|'puzzle'|'talk'|'use'|'focus'|'travel';done:boolean;parent:string;focus_rect:Rect|null;detail:boolean;destination:string;detail_text?:string}
export type GamePuzzle = {id:string;kind:'order'|'code'|'choice'|'match'|'cipher'|'photo';title:string;prompt:string;options:string[];rows:string[];code_length?:number;image?:string;image_rect?:Rect}
export type GameActive = {id:string;type:'puzzle';puzzle:GamePuzzle} | {id:string;type:'talk';title:string;choices:{id:string;text:string}[]}
export type GameState = {
  chapter:{id:string;story:string;title:string;description:string};version:number;sandbox:boolean;started:boolean
  focus:string|null;waits:{id:string;title:string;ends_at:number}[]
  scene:{id:string;title:string;image:string;objects:GameObject[];search:{id:string;text:string;found:boolean}[]}
  map:{id:string;title:string;available:boolean;visited:boolean}[]
  items:{id:string;name:string;description:string}[];notes:{id:string;text:string}[]
  tasks:{id:string;title:string;description:string;reward:number|null;optional:boolean;status:string}[];stars:number[];earned:number
  active:GameActive|null;ends_at:number|null;server_now:number;ready:boolean;departed:boolean
}
export type GameAction = {kind:'scene'|'interact'|'talk'|'solve'|'hint'|'close'|'close_focus'|'depart';target?:string;item?:string;choice?:string;answer?:string|string[]}
export type GameResult = {game:GameState;message:string}
