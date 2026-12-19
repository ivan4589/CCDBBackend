import { IsString, Length, IsOptional, IsUUID, IsEmail, Matches, IsIn, IsBoolean, IsInt, Min, Max, IsISO8601 } from 'class-validator';
import { Type } from 'class-transformer';
export class PageDto {
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100000) pagina=1;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) limite=20;
 @IsOptional() @IsString() @Length(1,120) buscar?:string;
 @IsOptional() @IsIn(['ACTIVO','PENDIENTE_VERIFICACION','BLOQUEADO','SUSPENDIDO','INACTIVO']) estado?:'ACTIVO'|'PENDIENTE_VERIFICACION'|'BLOQUEADO'|'SUSPENDIDO'|'INACTIVO';
}
export class ProfileDto {
 @IsOptional() @IsString() @Length(1,120) nombres?:string;
 @IsOptional() @IsString() @Length(1,120) apellidos?:string;
 @IsOptional() @IsString() @Length(5,30) celular?:string;
 @IsOptional() @IsString() @Length(1,30) tipo_documento?:string;
 @IsOptional() @IsString() @Length(1,40) documento_identidad?:string;
 @IsOptional() @IsString() @Length(1,60) emisor_documento?:string;
 @IsOptional() @IsString() @Length(1,500) domicilio?:string;
}
export class CreateUserDto {
 @IsEmail() @Length(3,254) correo!:string;
 @IsString() @Length(1,120) nombres!:string;
 @IsString() @Length(1,120) apellidos!:string;
 @Matches(/^\d{4}-\d{2}-\d{2}$/) fechaNacimiento!:string;
 @IsString() @Length(5,30) celular!:string;
}
export class ReasonDto { @IsString() @Length(3,500) motivo!:string; }
export class StatusDto extends ReasonDto {
 @IsIn(['ACTIVO','SUSPENDIDO','INACTIVO']) estado!:'ACTIVO'|'SUSPENDIDO'|'INACTIVO';
}
export class SecurityDto extends ReasonDto {
 @IsBoolean() mfa_requerido!:boolean;
 @IsOptional() @IsInt() @Min(5) @Max(1440) inactividad_minutos?:number;
 @IsOptional() @IsInt() @Min(15) @Max(43200) duracion_maxima_minutos?:number;
}
export class CatalogDto {
 @Matches(/^[A-Z][A-Z0-9_]{1,59}$/) codigo!:string;
 @IsString() @Length(1,120) nombre!:string;
}
export class CatalogEditDto {
 @IsOptional() @IsString() @Length(1,120) nombre?:string;
 @IsOptional() @IsBoolean() activo?:boolean;
}
export class UnitDto extends CatalogDto {
 @IsIn(['AREA','UNIDAD','GRUPO_PERSONAL']) tipo!:'AREA'|'UNIDAD'|'GRUPO_PERSONAL';
 @IsUUID() padre_id!:string;
}
export class UnitEditDto extends CatalogEditDto {}
export class AssignmentDto extends ReasonDto {
 @IsUUID() usuarioId!:string;
 @IsUUID() unidadId!:string;
 @IsOptional() @IsISO8601({strict:true,strictSeparator:true}) hasta?:string;
}
export class CargoAssignmentDto extends AssignmentDto { @IsUUID() cargoId!:string; }
export class MembershipDto extends ReasonDto {
 @IsIn(['VOLUNTARIO','PASANTE_PRACTICANTE','MODALIDAD_TITULACION','NINGUNA']) modalidad!:'VOLUNTARIO'|'PASANTE_PRACTICANTE'|'MODALIDAD_TITULACION'|'NINGUNA';
}
export class InstitutionDto {
 @IsString() @Length(1,200) nombre!:string;
 @IsString() @Length(1,80) tipo!:string;
 @IsOptional() @IsEmail() @Length(3,254) correo_contacto?:string;
 @IsOptional() @IsString() @Length(5,30) celular?:string;
 @IsOptional() @IsString() @Length(1,500) direccion?:string;
}
export class RepresentativeDto extends ReasonDto {
 @IsUUID() usuarioId!:string;
 @IsString() @Length(1,120) cargo!:string;
 @IsOptional() @IsISO8601({strict:true,strictSeparator:true}) hasta?:string;
}
export class FormationDto {
 @IsUUID() carrera_id!:string;
 @IsString() @Length(1,200) institucion_formadora!:string;
 @IsIn(['ESTUDIANTE','EGRESADO','TITULADO']) condicion!:'ESTUDIANTE'|'EGRESADO'|'TITULADO';
 @IsOptional() @IsString() @Length(1,60) periodo_cursado?:string;
}
export class AccreditationDto {
 @IsUUID() formacion_id!:string;
 @IsUUID() documento_id!:string;
 @IsOptional() @IsUUID() especialidad_id?:string;
 @IsString() @Length(1,200) titulo!:string;
 @IsOptional() @IsString() @Length(1,100) registro_profesional?:string;
}
export class ReviewDto extends ReasonDto {
 @IsIn(['VERIFICADO','OBSERVADO','RECHAZADO']) estado!:'VERIFICADO'|'OBSERVADO'|'RECHAZADO';
}
export class EmergencyDto {
 @IsString() @Length(1,180) nombre_completo!:string;
 @IsString() @Length(5,30) celular!:string;
 @IsString() @Length(1,80) relacion!:string;
}
export class TutorDto {
 @IsUUID() tutorPersonaId!:string;
 @IsUUID() menorPersonaId!:string;
 @IsString() @Length(1,80) relacion!:string;
}
export class AvalDto {
 @IsUUID() relacion_tutor_id!:string;
 @IsUUID() evidencia_id!:string;
 @IsIn(['CURSO','POSTULACION','ATENCION_PROFESIONAL','DIVULGACION_INFORME']) finalidad!:'CURSO'|'POSTULACION'|'ATENCION_PROFESIONAL'|'DIVULGACION_INFORME';
 @IsString() @Length(3,500) alcance_detalle!:string;
}
export class PdfDto {
 @IsIn(['IDENTIDAD','ACREDITACION','AVAL_PARENTAL','POSTULACION','OTRO']) contexto!:string;
 @IsString() @Length(1,255) nombre!:string;
 @IsString() @Length(8,13981016) contenido!:string;
}
