import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentAuditEntity } from './deployment-audit.entity';
import { DeploymentAuditService } from './deployment-audit.service';

describe('DeploymentAuditService', () => {
  it('records deployment events with release context', async () => {
    const module = await Test.createTestingModule({
      providers: [
        DeploymentAuditService,
        {
          provide: getRepositoryToken(DeploymentAuditEntity),
          useValue: {
            create: jest.fn().mockImplementation((value) => value),
            save: jest.fn().mockImplementation(async (value) => value),
          },
        },
      ],
    }).compile();
    const service = module.get(DeploymentAuditService);

    await expect(
      service.record({
        id: 'dep-77',
        releaseId: 'rel-77',
        status: 'ready',
      } as any, 'deployment.ready', { requestedBy: 'platform' }),
    ).resolves.toMatchObject({
      deploymentId: 'dep-77',
      eventType: 'deployment.ready',
      payload: expect.objectContaining({
        releaseId: 'rel-77',
        requestedBy: 'platform',
      }),
    });
  });
});
