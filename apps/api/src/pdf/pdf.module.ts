import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module";
import { PdfBrandService } from "./pdf-brand.service";

@Module({
  imports: [MediaModule],
  providers: [PdfBrandService],
  exports: [PdfBrandService],
})
export class PdfModule {}
