import { BadRequestException } from '@nestjs/common';
export function age(date:Date|null,at=new Date()):number{
 if(!date||!Number.isFinite(date.getTime()))return -1;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/La_Paz',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at);
 const part=(type:string)=>Number(today.find(p=>p.type===type)?.value);
 let a=part('year')-date.getUTCFullYear();
 if(part('month')<date.getUTCMonth()+1||(part('month')===date.getUTCMonth()+1&&part('day')<date.getUTCDate()))a--;
 return a;
}
export function birth(value:string){const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value||age(d)<13||age(d)>120)throw new BadRequestException('Fecha de nacimiento inválida o edad fuera de rango');return d;}
export function expiry(value?:string){if(!value)return null;const d=new Date(value);if(!Number.isFinite(d.getTime())||d<=new Date())throw new BadRequestException('Vigencia inválida');return d;}
export const active=(at=new Date())=>({revocado_en:null,desde:{lte:at},OR:[{hasta:null},{hasta:{gt:at}}]});
export const modalities={VOLUNTARIO:'RH_VOL',PASANTE_PRACTICANTE:'RH_PRA',MODALIDAD_TITULACION:'RH_MOD'} as const;
export function pdfBytes(value:string){
 if(value.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw new BadRequestException('Base64 inválido');
 const b=Buffer.from(value,'base64');
 if(b.length>10*1024*1024||b.length<16||b.subarray(0,5).toString()!=='%PDF-'||!b.subarray(-1024).toString('latin1').includes('%%EOF'))throw new BadRequestException('PDF inválido o mayor de 10 MiB');
 return b;
}
