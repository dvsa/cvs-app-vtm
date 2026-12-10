import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';

type TestTypePayload = Omit<TestResultSchema['testTypes'][number], 'secondaryCertificateNumber'> &
	Partial<Pick<TestResultSchema['testTypes'][number], 'secondaryCertificateNumber'>>;

export type TestResultPayload = Omit<TestResultSchema, 'testTypes'> & { testTypes: TestTypePayload[] };
