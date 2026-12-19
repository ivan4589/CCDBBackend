import { Body, Controller, Get, Post, Patch, Param, Query, ParseUUIDPipe, Req, UseGuards, Header, UseInterceptors, UploadedFile, StreamableFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard, type AuthRequest } from '../auth/auth-guard';
import { MembersService } from './members.service';
import { DocumentsService, type Upload } from './documents.service';
import { PageDto,ProfileDto,CreateUserDto,StatusDto,SecurityDto,CatalogDto,CatalogEditDto,UnitDto,UnitEditDto,AssignmentDto,CargoAssignmentDto,MembershipDto,InstitutionDto,RepresentativeDto,FormationDto,AccreditationDto,ReviewDto,EmergencyDto,TutorDto,AvalDto,ReasonDto } from './dto';
@Controller('members')
@UseGuards(AuthGuard)
export class MembersController {
 constructor(private m:MembersService,private docs:DocumentsService){}
 @Get('users') list(@Req() r:AuthRequest,@Query() q:PageDto){return this.m.list(r.principal!,q);}
 @Post('users') create(@Req() r:AuthRequest,@Body() d:CreateUserDto){return this.m.createUser(r.principal!,d);}
 @Get('users/:id') @Header('Cache-Control','no-store') profile(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.m.profile(r.principal!,id);}
 @Patch('users/:id') edit(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ProfileDto){return this.m.editProfile(r.principal!,id,d);}
 @Post('users/:id/status') status(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:StatusDto){return this.m.status(r.principal!,id,d);}
 @Post('users/:id/security') security(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:SecurityDto){return this.m.security(r.principal!,id,d);}
 @Get('users/:id/history') history(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.m.history(r.principal!,id);}
 @Post('users/:id/membership') membership(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:MembershipDto){return this.m.membership(r.principal!,id,d);}
 @Get('units') units(@Req() r:AuthRequest){return this.m.units(r.principal!);}
 @Get('units/:id/members') area(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:PageDto){return this.m.areaMembers(r.principal!,id,q);}
 @Post('units') createUnit(@Req() r:AuthRequest,@Body() d:UnitDto){return this.m.createUnit(r.principal!,d);}
 @Patch('units/:id') editUnit(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:UnitEditDto){return this.m.editUnit(r.principal!,id,d);}
 @Get('positions') positions(@Req() r:AuthRequest){return this.m.catalog(r.principal!,'cargo');}
 @Post('positions') position(@Req() r:AuthRequest,@Body() d:CatalogDto){return this.m.createCatalog(r.principal!,'cargo',d);}
 @Patch('positions/:id') editPosition(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:CatalogEditDto){return this.m.editCatalog(r.principal!,'cargo',id,d);}
 @Post('director/:id/bootstrap') director(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.appointDirector(r.principal!,id,d.motivo);}
 @Post('positions/assign') assignCargo(@Req() r:AuthRequest,@Body() d:CargoAssignmentDto){return this.m.assignCargo(r.principal!,d);}
 @Post('positions/assignments/:id/revoke') revokeCargo(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeAssignment(r.principal!,id,'cargo',d.motivo);}
 @Post('adscripcions') ads(@Req() r:AuthRequest,@Body() d:AssignmentDto){return this.m.assign(r.principal!,d,'adscription');}
 @Post('adscripcions/:id/revoke') revokeAds(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeAssignment(r.principal!,id,'adscription',d.motivo);}
 @Post('responsibilities') resp(@Req() r:AuthRequest,@Body() d:AssignmentDto){return this.m.assign(r.principal!,d,'responsibility');}
 @Post('responsibilities/:id/revoke') revokeResp(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeAssignment(r.principal!,id,'responsibility',d.motivo);}
 @Get('institutions') institutions(@Req() r:AuthRequest){return this.m.institutions(r.principal!);}
 @Get('institutions/admin') institutionAdmin(@Req() r:AuthRequest){return this.m.institutionAdmin(r.principal!);}
 @Post('institutions') createInstitution(@Req() r:AuthRequest,@Body() d:InstitutionDto){return this.m.createInstitution(r.principal!,d);}
 @Patch('institutions/:id') editInstitution(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:InstitutionDto){return this.m.editInstitution(r.principal!,id,d);}
 @Post('institutions/:id/deactivate') deactivate(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.deactivateInstitution(r.principal!,id,d.motivo);}
 @Get('institutions/:id/representatives') reps(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.m.representatives(r.principal!,id);}
 @Post('institutions/:id/representatives') rep(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:RepresentativeDto){return this.m.representative(r.principal!,id,d);}
 @Post('representatives/:id/revoke') revokeRep(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeRepresentative(r.principal!,id,d.motivo);}
 @Get('careers') careers(@Req() r:AuthRequest){return this.m.catalog(r.principal!,'carrera');}
 @Post('careers') career(@Req() r:AuthRequest,@Body() d:CatalogDto){return this.m.createCatalog(r.principal!,'carrera',d);}
 @Patch('careers/:id') editCareer(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:CatalogEditDto){return this.m.editCatalog(r.principal!,'carrera',id,d);}
 @Get('specialties') specialties(@Req() r:AuthRequest){return this.m.catalog(r.principal!,'especialidad');}
 @Post('specialties') specialty(@Req() r:AuthRequest,@Body() d:CatalogDto){return this.m.createCatalog(r.principal!,'especialidad',d);}
 @Patch('specialties/:id') editSpecialty(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:CatalogEditDto){return this.m.editCatalog(r.principal!,'especialidad',id,d);}
 @Post('specialties/:id/declare') declareSpecialty(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.m.specialty(r.principal!,id);}
 @Post('formation') formation(@Req() r:AuthRequest,@Body() d:FormationDto){return this.m.formation(r.principal!,d);}
 @Post('accreditations') accreditation(@Req() r:AuthRequest,@Body() d:AccreditationDto){return this.m.accreditation(r.principal!,d);}
 @Get('accreditations/pending') pendingAcc(@Req() r:AuthRequest){return this.m.pendingReviews(r.principal!,'credentials');}
 @Post('accreditations/:id/review') review(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReviewDto){return this.m.credentialReview(r.principal!,id,d);}
 @Post('credential-reviewers/:id/grant') grantReviewer(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.grantCredentialReviewer(r.principal!,id,d.motivo);}
 @Post('credential-reviewers/:id/revoke') revokeReviewer(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeCredentialReviewer(r.principal!,id,d.motivo);}
 @Get('users/:id/professional') professional(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.m.professional(r.principal!,id);}
 @Get('family') family(@Req() r:AuthRequest){return this.m.family(r.principal!);}
 @Get('family/pending') pendingFamily(@Req() r:AuthRequest){return this.m.pendingReviews(r.principal!,'family');}
 @Post('emergency') emergency(@Req() r:AuthRequest,@Body() d:EmergencyDto){return this.m.emergency(r.principal!,d);}
 @Post('tutors') tutor(@Req() r:AuthRequest,@Body() d:TutorDto){return this.m.tutor(r.principal!,d);}
 @Post('tutors/:id/review') tutorReview(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReviewDto){return this.m.reviewTutor(r.principal!,id,d);}
 @Post('tutors/:id/revoke') tutorRevoke(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeFamily(r.principal!,id,'tutor',d.motivo);}
 @Post('avals') aval(@Req() r:AuthRequest,@Body() d:AvalDto){return this.m.aval(r.principal!,d);}
 @Post('avals/:id/review') avalReview(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReviewDto){return this.m.reviewAval(r.principal!,id,d);}
 @Post('avals/:id/revoke') avalRevoke(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.m.revokeFamily(r.principal!,id,'aval',d.motivo);}
 @Get('documents') documents(@Req() r:AuthRequest){return this.docs.list(r.principal!);}
 @Get('documents/pending/:context') pendingDocs(@Req() r:AuthRequest,@Param('context') context:string){return this.docs.pending(r.principal!,context);}
 @Post('documents/:context') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024,files:1,fields:0,parts:1}})) upload(@Req() r:AuthRequest,@Param('context') context:string,@UploadedFile() file:Upload){return this.docs.upload(r.principal!,context,file);}
 @Get('documents/:id/download') @Header('Cache-Control','no-store') async download(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return new StreamableFile(await this.docs.download(r.principal!,id),{type:'application/pdf',disposition:'attachment; filename="documento.pdf"'});}
 @Post('documents/:id/reject') reject(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.docs.reject(r.principal!,id,d.motivo);}
}
