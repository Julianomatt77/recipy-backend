import { ApiProperty } from '@nestjs/swagger';

export class PhotoResponseDto {
  @ApiProperty({ example: '/uploads/6f1e0f1a-8b4a-4a7b-9c2d-1f2e3d4c5b6a.png' })
  photo: string;
}
