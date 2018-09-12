import { IsEnum, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export enum DeploymentEnvironment {
  Development = 'development',
  Staging = 'staging',
  Production = 'production',
}

export enum TargetNetwork {
  Mainnet = 'mainnet',
  Rinkeby = 'rinkeby',
  Kovan = 'kovan',
}

export class GasOverridesDto {
  @IsOptional()
  @IsString()
  @MaxLength(24)
  gasLimit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  gasPrice?: string;
}

export class CreateDeploymentRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  releaseId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  contractName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(42)
  requestedBy!: string;

  @IsEnum(DeploymentEnvironment)
  environment!: DeploymentEnvironment;

  @IsEnum(TargetNetwork)
  network!: TargetNetwork;

  @IsObject()
  constructorArgs!: Record<string, unknown>;

  @IsOptional()
  @ValidateNested()
  @Type(() => GasOverridesDto)
  gasOverrides?: GasOverridesDto;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
