import { IsEmail, IsString, Length, MaxLength, Matches, IsBoolean, Equals, IsOptional, IsUUID } from 'class-validator';
export class EmailDto { @IsEmail() @MaxLength(254) correo!:string; }
export class RegisterDto extends EmailDto {
  @IsString() @Length(1,120) nombres!:string;
  @IsString() @Length(1,120) apellidos!:string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) fechaNacimiento!:string;
  @IsString() @Length(5,30) celular!:string;
  @IsString() @Length(12,128) contrasena!:string;
  @Equals(true) aceptaPrivacidad!:boolean;
}
export class LoginDto extends EmailDto {
  @IsString() @Length(1,128) contrasena!:string;
  @IsOptional() @IsBoolean() recordar?:boolean;
  @IsOptional() @IsString() @Length(6,80) segundoFactor?:string;
}
export class OtpDto extends EmailDto { @Matches(/^\d{6}$/) codigo!:string; }
export class ResetDto extends OtpDto { @IsString() @Length(12,128) contrasena!:string; }
export class RefreshDto { @Matches(/^[A-Za-z0-9_-]{43}$/) refreshToken!:string; }
export class ChangeDto { @IsString() @Length(1,128) actual!:string; @IsString() @Length(12,128) nueva!:string; }
export class TotpDto { @Matches(/^\d{6}$/) codigo!:string; }
export class RevokeDto { @IsUUID() id!:string; }
export class GoogleDto { @IsString() @Length(20,8192) idToken!:string; @Matches(/^[A-Za-z0-9_-]{43}$/) nonce!:string; @IsOptional() @IsString() @Length(6,80) segundoFactor?:string; }
export class GoogleLinkDto extends GoogleDto { @IsString() @Length(1,128) contrasena!:string; }
export class EnrollDto { @IsString() @Length(1,128) contrasena!:string; }
export class GoogleRegisterDto {
  @IsString() @Length(20,8192) idToken!:string;
  @Matches(/^[A-Za-z0-9_-]{43}$/) nonce!:string;
  @IsString() @Length(1,120) nombres!:string;
  @IsString() @Length(1,120) apellidos!:string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) fechaNacimiento!:string;
  @IsString() @Length(5,30) celular!:string;
  @Equals(true) aceptaPrivacidad!:boolean;
}
