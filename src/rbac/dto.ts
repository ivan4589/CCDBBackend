import { IsString, Length, Matches, IsUUID, IsOptional, IsIn, IsISO8601, IsArray, ArrayMinSize, ArrayMaxSize, ValidateNested, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import type { Scope } from './policy';
export class RoleDto {
  @Matches(/^[A-Z][A-Z0-9_]{2,59}$/) codigo!:string;
  @IsString() @Length(1,120) nombre!:string;
  @IsOptional() @IsString() @Length(1,500) descripcion?:string;
}
export class EditRoleDto {
  @IsOptional() @IsString() @Length(1,120) nombre?:string;
  @IsOptional() @IsString() @Length(1,500) descripcion?:string;
  @IsOptional() @IsBoolean() activo?:boolean;
}
export class PermissionDto {
  @Matches(/^[a-z][a-z0-9_.]{2,99}$/) codigo!:string;
  @Matches(/^[a-z][a-z0-9_]{1,59}$/) recurso!:string;
  @Matches(/^[a-z][a-z0-9_]{1,59}$/) accion!:string;
  @IsIn(['GLOBAL','AREA','INSTITUCION','PROPIO']) alcance!:Scope;
  @IsOptional() @IsString() @Length(1,500) descripcion?:string;
}
export class RolePermissionDto { @IsUUID() permisoId!:string; @IsBoolean() habilitado!:boolean; }
export class GrantDto {
  @IsUUID() usuarioId!:string;
  @IsUUID() elementoId!:string;
  @IsIn(['GLOBAL','AREA','INSTITUCION','PROPIO']) alcance!:Scope;
  @IsOptional() @IsUUID() unidadId?:string;
  @IsOptional() @IsUUID() institucionId?:string;
  @IsOptional() @IsISO8601({strict:true,strictSeparator:true}) hasta?:string;
  @IsString() @Length(3,500) motivo!:string;
}
export class BulkDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({each:true}) @Type(()=>GrantDto) asignaciones!:GrantDto[];
}
export class ReasonDto { @IsString() @Length(3,500) motivo!:string; }
