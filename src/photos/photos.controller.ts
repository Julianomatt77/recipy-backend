import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-node';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PhotoResponseDto } from './dto/photo-response.dto.js';

@ApiTags('photos')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@ApiServiceUnavailableResponse()
@Controller('photos')
export class PhotosController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Envoyer une photo' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { photo: { type: 'string', format: 'binary' } },
      required: ['photo'],
    },
  })
  @ApiCreatedResponse({ type: PhotoResponseDto })
  @ApiBadRequestResponse()
  @ApiResponse({ status: 413, description: 'Fichier trop volumineux' })
  @UseInterceptors(FileInterceptor('photo'))
  envoyer(@UploadedFile() file?: Express.Multer.File): PhotoResponseDto {
    if (!file) {
      throw new BadRequestException('Fichier photo requis (champ photo)');
    }
    return { photo: `/uploads/${file.filename}` };
  }
}
