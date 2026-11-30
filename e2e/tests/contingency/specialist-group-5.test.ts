import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type {
	SpecialistCustomDefectsSchemaPut,
	TestResultSchema,
} from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { ContingencyVehicle } from '../../builders/contingency-test.builder';
import { CarBuilder } from '../../builders/vehicle/car.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { LgvBuilder } from '../../builders/vehicle/lgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { SmallTrlBuilder } from '../../builders/vehicle/small-trl.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { VoluntaryIvaTestBuilder } from '../../builders/voluntary-iva-test.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	abandonContingencyTest,
	startContingencyTest,
	startTestAmendment,
	submitContingencyTest,
	submitTestResult,
	verifyContingencyTest,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { addRequiredStandard } from '../../workflows/test-result/required-standards/add-required-standard.workflow';
import { removeRequiredStandard } from '../../workflows/test-result/required-standards/remove-required-standard.workflow';
import {
	fillRequiredStandardTest,
	verifyRequiredStandardTest,
} from '../../workflows/test-result/required-standards/required-standard-test.workflow';

type VehicleKind = 'psv' | 'hgv' | 'trl' | 'small-trl' | 'car-basic' | 'car-normal' | 'lgv-basic' | 'lgv-normal';

interface VoluntaryType {
	id: string;
	name: string;
	taxonomy: string[];
}

const types = {
	psv: { id: '153', name: 'Normal voluntary IVA inspection', taxonomy: ['Voluntary IVA', 'Normal inspection'] },
	heavy: { id: '190', name: 'Normal voluntary IVA inspection', taxonomy: ['Voluntary IVA', 'Normal inspection'] },
	light: { id: '191', name: 'Normal voluntary IVA inspection', taxonomy: ['Voluntary IVA', 'Normal inspection'] },
	basic: { id: '154', name: 'Basic voluntary IVA inspection', taxonomy: ['Voluntary IVA', 'Basic inspection'] },
	psvRetest: {
		id: '184',
		name: 'Normal voluntary IVA inspection retest',
		taxonomy: ['Retest', 'Voluntary IVA', 'Normal inspection'],
	},
	heavyRetest: {
		id: '196',
		name: 'Normal voluntary IVA inspection retest',
		taxonomy: ['Retest', 'Voluntary IVA', 'Normal inspection'],
	},
	lightRetest: {
		id: '197',
		name: 'Normal voluntary IVA inspection retest',
		taxonomy: ['Retest', 'Voluntary IVA', 'Normal inspection'],
	},
	basicRetest: {
		id: '185',
		name: 'Basic voluntary IVA inspection retest',
		taxonomy: ['Retest', 'Voluntary IVA', 'Basic inspection'],
	},
} satisfies Record<string, VoluntaryType>;

const inspections: Record<VehicleKind, VoluntaryType> = {
	psv: types.psv,
	hgv: types.heavy,
	trl: types.heavy,
	'small-trl': types.heavy,
	'car-basic': types.basic,
	'car-normal': types.light,
	'lgv-basic': types.basic,
	'lgv-normal': types.light,
};

function buildVehicle(kind: VehicleKind): ContingencyVehicle {
	switch (kind) {
		case 'psv':
			return new PsvBuilder().testable().withVrm().build();
		case 'hgv':
			return new HgvBuilder().testable().withVrm().build();
		case 'trl':
			return new TrlBuilder().testable().withTrailerId().build();
		case 'small-trl':
			return new SmallTrlBuilder().complete().withTrailerId().build();
		case 'car-basic':
		case 'car-normal':
			return new CarBuilder()
				.complete()
				.withVrm()
				.withEUVehicleCategory()
				.build({
					techRecord_vehicleSubclass: [kind === 'car-basic' ? 'n' : 'r'],
				});
		case 'lgv-basic':
		case 'lgv-normal':
			return new LgvBuilder()
				.complete()
				.withVrm()
				.withEUVehicleCategory()
				.build({
					techRecord_vehicleSubclass: [kind === 'lgv-basic' ? 'n' : 'r'],
				});
	}
}

interface VoluntaryScenario {
	kind: VehicleKind;
	type: VoluntaryType;
}

const test = apiTest.extend<{
	scenario: VoluntaryScenario;
	voluntary: { record: CreatedTechnicalRecord; builder: VoluntaryIvaTestBuilder };
	standards: SpecialistCustomDefectsSchemaPut[];
}>({
	scenario: [{ kind: 'hgv', type: types.heavy }, { option: true }],
	voluntary: async ({ scenario, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle = buildVehicle(scenario.kind);
		vehicle.techRecord_statusCode = scenario.type.taxonomy.includes('Retest') ? 'current' : 'provisional';
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new VoluntaryIvaTestBuilder(vehicle, record, visit, scenario.type)
				.withReason('Specialist group 5 voluntary IVA contingency regression')
				.withNotes('Voluntary IVA inspection regression'),
		});
	},
	standards: async ({ scenario, voluntary, testResultsApi }, use) => {
		const category = voluntary.builder.build().euVehicleCategory;
		if (!category) throw new Error('Voluntary IVA tests require an EU vehicle category.');
		const taxonomy = await testResultsApi.getRequiredStandards(category);
		const inspection = scenario.kind.endsWith('-basic') ? 'basic' : 'normal';
		const section = taxonomy[inspection]?.[0];
		if (!section || section.requiredStandards.length < 2) {
			throw new Error(`Two ${inspection} required standards are needed for ${category}.`);
		}
		await use(
			section.requiredStandards.slice(0, 2).map((standard) => ({
				...standard,
				sectionNumber: section.sectionNumber,
				sectionDescription: section.sectionDescription,
				additionalNotes: 'Required standard inspected during voluntary IVA',
				prs: false,
			}))
		);
	},
});

async function verifyVoluntary(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	await verifyRequiredStandardTest(pages, expected, saved);
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	const view = pages.viewTestResultPage;
	expect(actual.centralDocs).toBeUndefined();
	expect(actual.reapplicationDate ?? null).toBeNull();
	expect(actual.customDefects ?? []).toEqual([]);
	for (const field of ['reapplicationDate', 'testExpiryDate', 'testAnniversaryDate'] as const) {
		await expect(view.value(field)).toBeHidden();
	}
	if (type.testResult === TestResults.FAIL) {
		// New failures receive an API-generated number; amendments retain the existing certificate.
		expect(actual.certificateNumber).toBe(type.certificateNumber ?? actual.testNumber);
		await expect(view.value('certificateNumber')).toBeHidden();
	} else {
		expect(actual.certificateNumber).toBe(type.certificateNumber);
		await expect(view.value('certificateNumber')).toHaveText(type.certificateNumber ?? '');
	}
}

async function createVoluntary(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: VoluntaryScenario,
	expected: TestResultSchema
): Promise<void> {
	await startContingencyTest(pages, record, ['Specialist test', ...scenario.type.taxonomy]);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === scenario.type.id);
	const form = pages.createTestResultPage;
	for (const section of [form.defects, form.seatbelts, form.weights]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.requiredStandards.locator).toBeVisible();
	await fillRequiredStandardTest(pages, expected);
	const type = expected.testTypes[0];
	await expect(
		form.test.fields.testResult.locator.getByRole('radio', {
			name: new RegExp(`^${type.testResult === TestResults.ABANDONED ? TestResults.PASS : type.testResult}$`, 'i'),
		})
	).toBeChecked();
	await expect(form.test.fields.certificateNumber.locator).toBeVisible({
		visible: type.testResult !== TestResults.FAIL,
	});
	for (const field of ['issueRequired', 'reapplicationDate', 'testExpiryDate', 'testAnniversaryDate'] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
	if (type.testResult === TestResults.ABANDONED) await abandonContingencyTest(pages, expected);
	else await submitContingencyTest(pages, 'POST');
	await verifySavedContingencyTest(pages, expected);
}

test.describe(
	'Specialist group 5 voluntary IVA contingency tests',
	{ tag: ['@regression', '@test-result', '@contingency', '@specialist-group-5'] },
	() => {
		test.setTimeout(75_000);

		const creations: (VoluntaryScenario & { result: TestResults })[] = [
			{ kind: 'psv', type: types.psv, result: TestResults.PASS },
			{ kind: 'psv', type: types.psv, result: TestResults.FAIL },
			{ kind: 'psv', type: types.psvRetest, result: TestResults.PRS },
			{ kind: 'psv', type: types.psv, result: TestResults.ABANDONED },
			{ kind: 'hgv', type: types.heavy, result: TestResults.PASS },
			{ kind: 'hgv', type: types.heavyRetest, result: TestResults.FAIL },
			{ kind: 'hgv', type: types.heavy, result: TestResults.PRS },
			{ kind: 'hgv', type: types.heavy, result: TestResults.ABANDONED },
			{ kind: 'small-trl', type: types.heavy, result: TestResults.PASS },
			{ kind: 'trl', type: types.heavy, result: TestResults.FAIL },
			{ kind: 'trl', type: types.heavy, result: TestResults.PRS },
			{ kind: 'trl', type: types.heavy, result: TestResults.ABANDONED },
			{ kind: 'car-basic', type: types.basic, result: TestResults.PASS },
			{ kind: 'car-normal', type: types.light, result: TestResults.FAIL },
			{ kind: 'car-basic', type: types.basicRetest, result: TestResults.PRS },
			{ kind: 'car-normal', type: types.light, result: TestResults.ABANDONED },
			{ kind: 'lgv-normal', type: types.light, result: TestResults.PASS },
			{ kind: 'lgv-basic', type: types.basic, result: TestResults.FAIL },
			{ kind: 'lgv-normal', type: types.lightRetest, result: TestResults.PRS },
			{ kind: 'lgv-basic', type: types.basic, result: TestResults.ABANDONED },
		];
		for (const { kind, type, result } of creations) {
			test.describe(`${kind.toUpperCase()} ${type.name}`, () => {
				const scenario = { kind, type };
				test.use({ scenario });
				test(`creates a ${result.toUpperCase()} contingency test`, async ({
					page,
					voluntary,
					standards,
					testResultsApi,
				}) => {
					if (result === TestResults.ABANDONED) voluntary.builder.abandoned();
					else if (result === TestResults.FAIL || result === TestResults.PRS) {
						voluntary.builder.withRequiredStandards([{ ...standards[0], prs: result === TestResults.PRS }]);
						if (result === TestResults.FAIL) voluntary.builder.withProhibition();
					}
					const expected = voluntary.builder.build();
					const pages = new PageFactory(page);
					await createVoluntary(pages, voluntary.record, scenario, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved voluntary IVA test URL must contain the test result ID.');
					await verifyVoluntary(pages, expected, await testResultsApi.get(voluntary.record.systemNumber, id));
				});
			});
		}

		const amendmentKinds: VehicleKind[] = ['hgv', 'car-basic'];
		for (const kind of amendmentKinds) {
			test.describe(`${kind.toUpperCase()} voluntary IVA amendments`, () => {
				const scenario = { kind, type: inspections[kind] };
				test.use({ scenario });
				for (const result of [TestResults.FAIL, TestResults.PASS]) {
					test(`amends ${result === TestResults.FAIL ? 'PASS to FAIL by adding' : 'FAIL to PASS by removing'} a required standard and preserves history`, async ({
						page,
						voluntary,
						standards,
						testResultsApi,
					}) => {
						if (result === TestResults.PASS) voluntary.builder.withRequiredStandards([standards[0]]);
						const original = await testResultsApi.create(voluntary.builder.build());
						const pages = new PageFactory(page);
						await openTechnicalRecord(pages, voluntary.record);
						await viewContingencyTest(pages, scenario.type.name);
						await startTestAmendment(pages);
						if (result === TestResults.PASS) {
							if (!standards[0].refCalculation) throw new Error('Removing a required standard requires a reference.');
							await removeRequiredStandard(pages, standards[0].refCalculation);
							voluntary.builder.pass();
						} else {
							voluntary.builder.withRequiredStandards([standards[0]]);
							await pages.amendTestResultPage.vehicle.fill({ euVehicleCategory: original.euVehicleCategory });
							await addRequiredStandard(pages, standards[0]);
						}
						voluntary.builder
							.withProhibition(result === TestResults.FAIL)
							.withReason('Correct voluntary IVA inspection outcome')
							.withNotes('Voluntary IVA outcome corrected after review');
						const expected = voluntary.builder.build();
						await pages.amendTestResultPage.test.fill({
							certificateNumber: expected.testTypes[0].certificateNumber,
							prohibitionIssued: expected.testTypes[0].prohibitionIssued,
						});
						if (result === TestResults.FAIL) {
							expected.testTypes[0].certificateNumber = original.testTypes[0].certificateNumber;
						}
						for (const field of ['issueRequired', 'reapplicationDate', 'testExpiryDate'] as const) {
							await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
						}
						await pages.amendTestResultPage.notes.fill({
							additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded,
						});
						await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
						await submitContingencyTest(pages, 'PUT');
						const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
						for (const reload of [false, true]) {
							if (reload) await page.reload();
							await pages.viewTestResultPage.accordions.open();
							await verifyContingencyTest(pages, expected, [
								expected.reasonForCreation ?? '',
								original.reasonForCreation ?? '',
							]);
							await verifyVoluntary(pages, expected, saved);
						}
						expect(saved.testHistory).toHaveLength(1);
						const historical = saved.testHistory?.[0];
						if (!historical) throw new Error('The original voluntary IVA test must be retained in history.');
						expect(historical.testTypes[0].testResult).toBe(original.testTypes[0].testResult);
						expect(historical.testTypes[0].requiredStandards ?? []).toEqual(
							original.testTypes[0].requiredStandards ?? []
						);
						await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
						await expect(pages.viewTestResultPage.result).toHaveText(
							new RegExp(original.testTypes[0].testResult ?? '', 'i')
						);
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, original, []);
						await verifyVoluntary(pages, original, historical);
					});
				}
			});
		}

		test('cancels a submitted voluntary IVA test and retains its original history', async ({
			page,
			voluntary,
			testResultsApi,
		}) => {
			const original = await testResultsApi.create(voluntary.builder.build());
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, voluntary.record);
			await viewContingencyTest(pages, types.heavy.name);
			await pages.viewTestResultPage.cancelTestButton.click();
			const reason = 'Voluntary IVA submitted against the wrong vehicle';
			await pages.confirmCancelTestPage.reason.fill(reason);
			await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
			await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
			await verifySavedContingencyTest(pages, original, [reason, original.reasonForCreation ?? ''], 'cancelled');
			await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
			await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
			const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
			expect(saved.testStatus).toBe('cancelled');
			expect(saved.reasonForCancellation).toBe(reason);
			expect(saved.testHistory).toHaveLength(1);
			expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(TestResults.PASS);
			expect(saved.testHistory?.[0].testTypes[0].certificateNumber).toBe(original.testTypes[0].certificateNumber);
		});

		test.describe('Shared result calculation and certificate validation', () => {
			const scenario: VoluntaryScenario = { kind: 'car-basic', type: types.basic };
			test.use({ scenario });

			test('keeps mixed repaired and unresolved required standards as FAIL', async ({
				page,
				voluntary,
				standards,
				testResultsApi,
			}) => {
				const expected = voluntary.builder
					.withRequiredStandards([{ ...standards[0], prs: true }, standards[1]])
					.build();
				const pages = new PageFactory(page);
				await createVoluntary(pages, voluntary.record, scenario, expected);
				const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
				if (!id) throw new Error('Saved voluntary IVA test URL must contain the test result ID.');
				await verifyVoluntary(pages, expected, await testResultsApi.get(voluntary.record.systemNumber, id));
			});

			test('requires a certificate for PASS', async ({ page, voluntary }) => {
				const pages = new PageFactory(page);
				await startContingencyTest(pages, voluntary.record, ['Specialist test', ...scenario.type.taxonomy]);
				await fillRequiredStandardTest(pages, voluntary.builder.build());
				await pages.createTestResultPage.test.fill({ certificateNumber: '' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('Certificate number is required');
			});
		});
	}
);
