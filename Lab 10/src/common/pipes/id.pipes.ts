import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { STAGES, trace } from '../request-context';

/** STAGE 4 - custom pipe: route param must be a positive whole number ("7" -> 7). */
@Injectable()
export class PositiveIntPipe implements PipeTransform<string, number> {
  transform(value: string, metadata: ArgumentMetadata): number {
    const name = metadata.data ?? 'id';
    if (!/^\d+$/.test(value) || Number(value) < 1) {
      trace(STAGES.pipe, `PositiveIntPipe rejected ${name}="${value}"`);
      throw new BadRequestException(`${name} must be a positive whole number`);
    }
    trace(STAGES.pipe, `PositiveIntPipe ${name}: "${value}" -> ${Number(value)}`);
    return Number(value);
  }
}

/**
 * STAGE 4 - custom pipe: customers see order codes like KG-1001 (lower case is accepted);
 * the database key is the number, so "kg-1001" -> 1001.
 */
@Injectable()
export class OrderIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const code = String(value).trim().toUpperCase();
    if (!/^KG-\d{4,9}$/.test(code)) {
      trace(STAGES.pipe, `OrderIdPipe rejected "${value}"`);
      throw new BadRequestException('order id must look like KG-1001');
    }
    const id = Number(code.slice(3));
    trace(STAGES.pipe, `OrderIdPipe "${value}" -> ${id}`);
    return id;
  }
}
