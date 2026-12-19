import type { Request, Response, NextFunction, CookieOptions } from 'express';
const ACCESS='ccdb_access', REFRESH='ccdb_refresh';
const opts:CookieOptions={httpOnly:true,sameSite:'strict',secure:false,path:'/'};
// Local HTTP only. Production must use HTTPS/Secure and explicitly reviewed origin policy.
export function browserSession(frontendOrigin:string){
  return (req:Request,res:Response,next:NextFunction)=>{
    const access=typeof req.cookies?.[ACCESS]==='string'?req.cookies[ACCESS]:undefined;
    const refresh=typeof req.cookies?.[REFRESH]==='string'?req.cookies[REFRESH]:undefined;
    const browser=req.get('X-CCDB-Client')==='browser';
    const cookieAuth=!req.headers.authorization&&!!access;
    const unsafe=!['GET','HEAD','OPTIONS'].includes(req.method);
    if(req.method!=='OPTIONS'&&(browser||(unsafe&&(cookieAuth||!!refresh)))){
      if(!browser||req.get('Origin')!==frontendOrigin){
        res.status(403).json({statusCode:403,message:'Origen o cabecera CSRF no válida'});return;
      }
    }
    if(cookieAuth)req.headers.authorization='Bearer '+access;
    next();
  };
}
export function isBrowser(req:Request){return req.get('X-CCDB-Client')==='browser';}
export function refreshBody(req:Request,body:unknown){
  if(!isBrowser(req))return body;
  return {refreshToken:typeof req.cookies?.[REFRESH]==='string'?req.cookies[REFRESH]:''};
}
export function sessionResponse(req:Request,res:Response,result:object){
  if(!isBrowser(req))return result;
  if(!('accessToken' in result)||!('refreshToken' in result)||typeof result.accessToken!=='string'||typeof result.refreshToken!=='string')return result;
  res.cookie(ACCESS,result.accessToken,{...opts,maxAge:900000});
  // DB enforces shorter role/session duration; cookie expiry is not authorization.
  res.cookie(REFRESH,result.refreshToken,{...opts,maxAge:30*86400000});
  const {accessToken:_access,refreshToken:_refresh,...safe}=result;
  return safe;
}
export function clearSession(res:Response){res.clearCookie(ACCESS,opts);res.clearCookie(REFRESH,opts);}
