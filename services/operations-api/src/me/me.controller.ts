import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentDisplayName } from '../auth/current-display-name.decorator';
import { CurrentGivenName } from '../auth/current-given-name.decorator';

export interface MeResponse {
  firstName: string | null;
  displayName: string | null;
}

@Controller('me')
@UseGuards(AuthGuard)
export class MeController {
  // The person comes only from the verified token, never from path, query or body.
  @Get()
  getMe(
    @CurrentGivenName() givenName: string | undefined,
    @CurrentDisplayName() displayName: string | undefined,
  ): MeResponse {
    return { firstName: givenName ?? null, displayName: displayName ?? null };
  }
}
