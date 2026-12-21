import { IsString, IsUUID, IsIn, IsArray, ArrayMinSize, ArrayMaxSize, ArrayUnique, Length, Matches, IsOptional, Equals, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
export class ChildDto { @IsString() @Length(1,120) nombres!:string; @IsString() @Length(1,120) apellidos!:string; @Matches(/^\d{4}-\d{2}-\d{2}$/) fechaNacimiento!:string; @IsIn(['Hijo','Hija','Tutela legal']) relacion!:string; @Matches(/^DEMO-[A-Z0-9-]{1,30}$/) documento!:string; }
export class EnrollmentDto { @IsIn(['musica-andina','oratoria','danza']) course!:string; @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsUUID('4',{each:true}) participants!:string[]; @Equals(true) consent!:boolean; }
export class DocumentDto { @IsIn(['carta','ci','cv','croquis']) requirement!:string; @IsUUID() documentId!:string; }
export class ApplicationDto { @IsIn(['apoyo-escolar','diseno','proyectos']) call!:string; @IsArray() @ArrayMinSize(4) @ArrayMaxSize(4) @ValidateNested({each:true}) @Type(()=>DocumentDto) documents!:DocumentDto[]; }
export class IncorporationDto { @IsUUID() areaId!:string; @IsUUID() unitId!:string; @IsUUID() supervisorId!:string; @IsOptional() @IsUUID() cargoId?:string; }
