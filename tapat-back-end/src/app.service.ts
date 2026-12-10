import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  // A plain answer for health checks. It does not reveal anything about the data.
  async getHello(): Promise<string> {
    return 'TAPAT API is running';
  }
}
