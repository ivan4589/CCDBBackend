import { Body, Controller, Get, Post, Param, ParseUUIDPipe, Req, UseGuards, Header } from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth-guard';
import { DemoService } from './demo.service';
import { ChildDto, EnrollmentDto, ApplicationDto, IncorporationDto } from './demo.dto';
@Controller('demo') @UseGuards(AuthGuard)
export class DemoController {
 constructor(private d:DemoService){}
 @Get('status') @Header('Cache-Control','no-store') status(@Req() r:AuthRequest){return this.d.status(r.principal!);}
 @Get('family') @Header('Cache-Control','no-store') family(@Req() r:AuthRequest){return this.d.family(r.principal!);}
 @Post('children') @Header('Cache-Control','no-store') child(@Req() r:AuthRequest,@Body() d:ChildDto){return this.d.child(r.principal!,d);}
 @Post('tutors/:id/verify') @Header('Cache-Control','no-store') verify(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.verify(r.principal!,id);}
 @Post('enrollments') @Header('Cache-Control','no-store') enroll(@Req() r:AuthRequest,@Body() d:EnrollmentDto){return this.d.enroll(r.principal!,d);}
 @Post('enrollments/:id/confirm') @Header('Cache-Control','no-store') confirm(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.confirm(r.principal!,id);}
 @Post('applications') @Header('Cache-Control','no-store') apply(@Req() r:AuthRequest,@Body() d:ApplicationDto){return this.d.apply(r.principal!,d);}
 @Post('applications/:id/review') @Header('Cache-Control','no-store') review(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.review(r.principal!,id);}
 @Post('applications/:id/incorporate') @Header('Cache-Control','no-store') incorporate(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:IncorporationDto){return this.d.incorporate(r.principal!,id,d);}
 @Get('mine') @Header('Cache-Control','no-store') mine(@Req() r:AuthRequest){return this.d.mine(r.principal!);}
 @Get('admin') @Header('Cache-Control','no-store') admin(@Req() r:AuthRequest){return this.d.admin(r.principal!);}
 @Get('catalogs') @Header('Cache-Control','no-store') catalogs(@Req() r:AuthRequest){return this.d.catalogs(r.principal!);}
}
