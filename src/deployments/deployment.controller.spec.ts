import { DeploymentController } from './deployment.controller';

describe('DeploymentController', () => {
  it('normalizes list query flags before delegating to the service', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([]),
      approveRequest: jest.fn(),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn(),
    } as any;
    const controller = new DeploymentController(deploymentService, orchestrator);

    await controller.list({
      requestedBy: 'release-operator',
      includeFailures: 'true' as any,
      limit: '25' as any,
    });

    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      requestedBy: 'release-operator',
      includeFailures: true,
      limit: 25,
    });
  });

  it('forwards approval overrides to the deployment service', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      listRequests: jest.fn(),
      approveRequest: jest.fn().mockResolvedValue({
        id: 'dep-77',
      }),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      {
        prepareForBroadcast: jest.fn(),
      } as any,
    );

    await expect(
      controller.approve(
        'dep-77',
        'release-manager',
        'vpn outage required override approval',
      ),
    ).resolves.toMatchObject({
      id: 'dep-77',
    });
    expect(deploymentService.approveRequest).toHaveBeenCalledWith(
      'dep-77',
      'release-manager',
      'vpn outage required override approval',
    );
  });
});
