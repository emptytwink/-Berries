export type Product = {id:number; name:string; category:string; description:string; terms:string; price:number; old_price:number|null; image:string; active:boolean; available:boolean; popular:boolean; favorite:boolean}
export type User = {id:number; name:string; email:string; admin:boolean; balance:number; csrf:string}
export type Coupon = {id:number; name:string; percent:number; product_id:number|null; category:string|null; expires:string; active:boolean; used:boolean}
export type Order = {id:number; product_id:number; name:string; original:number; total:number; status:string; created:string; coupon_id:number|null}
export type Ledger = {id:number; delta:number; reason:string; created:string}
export type Spin = {id:number; name:string; description:string; created:string}
export type Profile = {ledger:Ledger[]; coupons:Coupon[]; spins:Spin[]; favorites:number[]}
export type Wheel = {next_at:string|null; prizes:{id:number;name:string}[]}
