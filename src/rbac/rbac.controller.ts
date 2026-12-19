import { Body, Controller, Get, Post, Patch, Param, ParseUUIDPipe, Req, UseGuards, Header } from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth-guard';
import { RbacService } from './rbac.service';
import { RoleDto, EditRoleDto, PermissionDto, RolePermissionDto, GrantDto, BulkDto, ReasonDto } from './dto';
@Controller('rbac')
@UseGuards(AuthGuard)
export class RbacController {
  constructor(private service:RbacService){}
  @Get('me') @Header('Cache-Control','no-store') me(@Req() r:AuthRequest){return this.service.effective(r.principal!);}
  @Get('roles') roles(@Req() r:AuthRequest){return this.service.roles(r.principal!);}
  @Get('permissions') permissions(@Req() r:AuthRequest){return this.service.permissions(r.principal!);}
  @Get('users/:id/assignments') assignments(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string){return this.service.assignments(r.principal!,id);}
  @Post('roles') createRole(@Req() r:AuthRequest,@Body() d:RoleDto){return this.service.createRole(r.principal!,d);}
  @Patch('roles/:id') editRole(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:EditRoleDto){return this.service.editRole(r.principal!,id,d);}
  @Post('permissions') createPermission(@Req() r:AuthRequest,@Body() d:PermissionDto){return this.service.createPermission(r.principal!,d);}
  @Post('roles/:id/permissions') rolePermission(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:RolePermissionDto){return this.service.rolePermission(r.principal!,id,d.permisoId,d.habilitado);}
  @Post('grants/roles') grantRole(@Req() r:AuthRequest,@Body() d:GrantDto){return this.service.grantOne(r.principal!,d,'role');}
  @Post('grants/permissions') grantPermission(@Req() r:AuthRequest,@Body() d:GrantDto){return this.service.grantOne(r.principal!,d,'permission');}
  @Post('grants/roles/bulk') bulkRole(@Req() r:AuthRequest,@Body() d:BulkDto){return this.service.bulk(r.principal!,d.asignaciones,'role');}
  @Post('grants/permissions/bulk') bulkPermission(@Req() r:AuthRequest,@Body() d:BulkDto){return this.service.bulk(r.principal!,d.asignaciones,'permission');}
  @Post('grants/roles/:id/revoke') revokeRole(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.service.revoke(r.principal!,id,'role',d.motivo);}
  @Post('grants/permissions/:id/revoke') revokePermission(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.service.revoke(r.principal!,id,'permission',d.motivo);}
}
