import { Body, Controller, Get, Post, Param, ParseUUIDPipe, Req, UseGuards, Header } from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth-guard';
import { DemoService } from './demo.service';
import { ChildDto, EnrollmentDto, ApplicationDto, IncorporationDto } from './demo.dto';
@Controller('demo') @UseGuards(AuthGuard) @Header('Cache-Control','no-store')
export class DemoController {
 constructor(private d:DemoService){}
 @Get('status') status(@Req() r:AuthRequest){return this.d.status(r.principal!);}
 @Get('family') family(@Req() r:AuthRequest){return this.d.family(r.principal!);}
 @Post('children') child(@Req() r:AuthRequest,@Body() d:ChildDto){return this.d.child(r.principal!,d);}
 @Post('tutors/:id/verify') verify(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.verify(r.principal!,id);}
 @Post('enrollments') enroll(@Req() r:AuthRequest,@Body() d:EnrollmentDto){return this.d.enroll(r.principal!,d);}
 @Post('enrollments/:id/confirm') confirm(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.confirm(r.principal!,id);}
 @Post('applications') apply(@Req() r:AuthRequest,@Body() d:ApplicationDto){return this.d.apply(r.principal!,d);}
 @Post('applications/:id/review') review(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.d.review(r.principal!,id);}
 @Post('applications/:id/incorporate') incorporate(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:IncorporationDto){return this.d.incorporate(r.principal!,id,d);}
 @Get('mine') mine(@Req() r:AuthRequest){return this.d.mine(r.principal!);}
 @Get('admin') admin(@Req() r:AuthRequest){return this.d.admin(r.principal!);}
 @Get('catalogs') catalogs(@Req() r:AuthRequest){return this.d.catalogs(r.principal!);}
}
