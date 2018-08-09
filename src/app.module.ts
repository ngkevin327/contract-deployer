import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import environmentPolicy from './config/environment-policy';
import networkConfig from './config/network.config';
import runtimeConfig from './config/runtime.config';
import { DeploymentModule } from './deployments/deployment.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      load: [runtimeConfig, networkConfig, environmentPolicy],
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'deployments',
      synchronize: false,
      autoLoadEntities: true,
    }),
    DeploymentModule,
  ],
})
export class AppModule {}
