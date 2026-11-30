import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type {
	SpecialistCustomDefectsSchemaPut,
	TestResultSchema,
} from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { VehicleClassDescription } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/vehicleClassDescription.enum.js';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import type { ContingencyVehicle } from '../../builders/contingency-test.builder';
import { SpecialistTestBuilder } from '../../builders/specialist-test.builder';
import { CarBuilder } from '../../builders/vehicle/car.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { LgvBuilder } from '../../builders/vehicle/lgv.builder';
import { MotorcycleBuilder } from '../../builders/vehicle/motorcycle.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { SmallTrlBuilder } from '../../builders/vehicle/small-trl.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	abandonContingencyTest,
	fillContingencyTest,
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

type VehicleKind =
	| 'psv'
	| 'hgv'
	| 'trl'
	| 'small-trl'
	| 'car-basic'
	| 'car-normal'
	| 'lgv-basic'
	| 'lgv-normal'
	| 'moped'
	| 'unbodied'
	| 'bodied';

interface SpecialistType {
	id: string;
	name: string;
	taxonomy: string[];
}

const types = {
	basic: { id: '125', name: 'Basic IVA inspection', taxonomy: ['IVA', 'Basic inspection'] },
	normalPsv: { id: '126', name: 'Normal IVA inspection', taxonomy: ['IVA', 'Normal inspection'] },
	normalHeavy: { id: '186', name: 'Normal IVA inspection', taxonomy: ['IVA', 'Normal inspection'] },
	normalLight: { id: '187', name: 'Normal IVA inspection', taxonomy: ['IVA', 'Normal inspection'] },
	basicAppeal: {
		id: '129',
		name: 'Appeal on a basic IVA inspection',
		taxonomy: ['IVA', 'Appeal', 'Basic inspection'],
	},
	moped: {
		id: '133',
		name: 'Full MSVA moped vehicle inspection',
		taxonomy: ['MSVA', 'Full inspection', 'Moped vehicle'],
	},
	unbodied: {
		id: '134',
		name: 'Full MSVA unbodied vehicle inspection',
		taxonomy: ['MSVA', 'Full inspection', 'Unbodied vehicle'],
	},
	bodied: {
		id: '135',
		name: 'Full MSVA bodied vehicle inspection',
		taxonomy: ['MSVA', 'Full inspection', 'Bodied vehicle'],
	},
	paidRetest: {
		id: '192',
		name: 'Paid normal IVA inspection retest',
		taxonomy: ['Retest', 'IVA', 'Normal inspection', 'Paid'],
	},
	freeMsvaRetest: {
		id: '170',
		name: 'Free MSVA unbodied vehicle retest',
		taxonomy: ['Retest', 'MSVA', 'Unbodied vehicle', 'Free'],
	},
} satisfies Record<string, SpecialistType>;

const inspections: Record<VehicleKind, SpecialistType> = {
	psv: types.normalPsv,
	hgv: types.normalHeavy,
	trl: types.normalHeavy,
	'small-trl': types.normalHeavy,
	'car-basic': types.basic,
	'car-normal': types.normalLight,
	'lgv-basic': types.basic,
	'lgv-normal': types.normalLight,
	moped: types.moped,
	unbodied: types.unbodied,
	bodied: types.bodied,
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
		case 'moped':
		case 'unbodied':
		case 'bodied':
			return new MotorcycleBuilder()
				.complete()
				.withVrm()
				.build({
					techRecord_euVehicleCategory:
						kind === 'moped'
							? EUVehicleCategory.l1E
							: kind === 'bodied'
								? EUVehicleCategory.L5E
								: EUVehicleCategory.L3E,
					techRecord_vehicleClass_description:
						kind === 'moped'
							? VehicleClassDescription.MotorbikesUpTo200cc
							: kind === 'bodied'
								? VehicleClassDescription._3Wheelers
								: VehicleClassDescription.MotorbikesOver200ccOrWithASidecar,
					techRecord_numberOfWheelsDriven: kind === 'bodied' ? 3 : 2,
				});
	}
}

interface SpecialistScenario {
	kind: VehicleKind;
	type: SpecialistType;
}

const test = apiTest.extend<{
	scenario: SpecialistScenario;
	specialistTest: { record: CreatedTechnicalRecord; builder: SpecialistTestBuilder };
	standards: SpecialistCustomDefectsSchemaPut[];
}>({
	scenario: [{ kind: 'hgv', type: inspections.hgv }, { option: true }],
	specialistTest: async ({ scenario, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle = buildVehicle(scenario.kind);
		vehicle.techRecord_statusCode = scenario.type.taxonomy.includes('Retest') ? 'current' : 'provisional';
		const record = await technicalRecordsApi.create(vehicle);
		await use({
			record,
			builder: new SpecialistTestBuilder(vehicle, record, await testResultsApi.getVisit(), scenario.type),
		});
	},
	standards: async ({ scenario, specialistTest, testResultsApi }, use) => {
		const category = specialistTest.builder.build().euVehicleCategory;
		if (!category) throw new Error('Specialist tests require an EU vehicle category.');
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
				additionalNotes: 'Required standard inspected during specialist contingency test',
				prs: false,
			}))
		);
	},
});

async function selectSpecialistTest(pages: PageFactory, record: CreatedTechnicalRecord, type: SpecialistType) {
	await startContingencyTest(pages, record, ['Specialist test', ...type.taxonomy]);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === type.id);
}

async function fillSpecialistTest(pages: PageFactory, expected: TestResultSchema) {
	const type = expected.testTypes[0];
	await pages.createTestResultPage.vehicle.fill({ euVehicleCategory: expected.euVehicleCategory });
	for (const standard of type.requiredStandards ?? []) await addRequiredStandard(pages, standard);
	const passing =
		type.testResult === TestResults.PASS ||
		type.testResult === TestResults.PRS ||
		type.testResult === TestResults.ABANDONED;
	await fillContingencyTest(pages, expected, {
		issueRequired: passing ? type.centralDocs?.issueRequired : undefined,
		certificateNumber: passing ? type.certificateNumber : undefined,
		prohibitionIssued: type.prohibitionIssued,
		reapplicationDate: type.testResult === TestResults.FAIL ? type.reapplicationDate : undefined,
	});
}

async function verifySpecialistDetails(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema) {
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(saved).toMatchObject({
		systemNumber: expected.systemNumber,
		vin: expected.vin,
		vehicleType: expected.vehicleType,
		countryOfRegistration: expected.countryOfRegistration,
		euVehicleCategory: expected.euVehicleCategory,
	});
	expect(actual).toMatchObject({
		testTypeId: type.testTypeId,
		testResult: type.testResult,
		prohibitionIssued: type.prohibitionIssued,
		additionalNotesRecorded: type.additionalNotesRecorded,
	});
	expect(actual.testTypeStartTimestamp).toBe(type.testTypeStartTimestamp);
	expect(actual.testTypeEndTimestamp).toBe(type.testTypeEndTimestamp);
	expect(actual.requiredStandards ?? []).toEqual(type.requiredStandards ?? []);
	const links = pages.viewTestResultPage.requiredStandards.requiredStandardLinks;
	await expect(links).toHaveCount(type.requiredStandards?.length ?? 0);
	for (const standard of type.requiredStandards ?? []) {
		const row = pages.viewTestResultPage.requiredStandards.content.getByRole('row').filter({
			has: pages.page.getByRole('link', { name: standard.refCalculation, exact: true }),
		});
		await expect(row).toContainText(standard.requiredStandard ?? '');
		await expect(row.locator('app-tag')).toHaveText(standard.prs ? 'Yes' : 'No');
	}
	if (type.testResult === TestResults.FAIL) {
		expect(actual.reapplicationDate?.slice(0, 10)).toBe(type.reapplicationDate?.slice(0, 10));
		const [year, month, day] = (type.reapplicationDate ?? '').slice(0, 10).split('-');
		await expect(pages.viewTestResultPage.value('reapplicationDate')).toHaveText(`${day}/${month}/${year}`);
	}
	if (type.testResult === TestResults.PASS || type.testResult === TestResults.PRS) {
		const heavy = expected.vehicleType === 'hgv' || expected.vehicleType === 'trl';
		const certificate = type.centralDocs?.issueRequired && !heavy ? '000000' : type.certificateNumber;
		expect(actual.certificateNumber).toBe(certificate);
		await expect(pages.viewTestResultPage.value('certificate')).toHaveText(certificate ?? '');
	}
}

async function createSpecialistTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: SpecialistScenario,
	expected: TestResultSchema,
	api: TestResultsApi
) {
	await selectSpecialistTest(pages, record, scenario.type);
	const form = pages.createTestResultPage;
	await expect(form.defects.locator).toBeHidden();
	await expect(form.seatbelts.locator).toBeHidden();
	await expect(form.weights.locator).toBeHidden();
	await fillSpecialistTest(pages, expected);
	await form.test.open();
	const type = expected.testTypes[0];
	const passing = type.testResult === TestResults.PASS || type.testResult === TestResults.PRS;
	if (type.testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await expect(
			form.test.fields.testResult.locator.getByRole('radio', { name: new RegExp(`^${type.testResult}$`, 'i') })
		).toBeChecked();
		const heavy = expected.vehicleType === 'hgv' || expected.vehicleType === 'trl';
		await expect(form.test.fields.certificateNumber.locator).toBeVisible({
			visible: passing && (heavy || !type.centralDocs?.issueRequired),
		});
		await expect(form.test.fields.reapplicationDate.locator).toBeVisible({
			visible: type.testResult === TestResults.FAIL,
		});
		await expect(form.test.fields.testExpiryDate.locator).toBeHidden();
		await submitContingencyTest(pages, 'POST');
	}
	await verifySavedContingencyTest(pages, expected);
	const id = new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!id) throw new Error('Saved specialist test URL must contain the test result ID.');
	const saved = await api.get(record.systemNumber, id);
	await verifySpecialistDetails(pages, expected, saved);
	return saved;
}

test.describe(
	'Specialist group 1 IVA and MSVA contingency tests',
	{
		tag: ['@regression', '@test-result', '@contingency', '@specialist-group-1'],
	},
	() => {
		test.setTimeout(75_000);

		const creationScenarios: (SpecialistScenario & { result: TestResults; centrally?: boolean })[] = [
			{ kind: 'psv', type: types.normalPsv, result: TestResults.PASS },
			{ kind: 'psv', type: types.normalPsv, result: TestResults.FAIL },
			{ kind: 'psv', type: types.normalPsv, result: TestResults.PRS },
			{ kind: 'psv', type: types.normalPsv, result: TestResults.ABANDONED },
			{ kind: 'hgv', type: types.normalHeavy, result: TestResults.PASS, centrally: true },
			{ kind: 'hgv', type: types.paidRetest, result: TestResults.FAIL },
			{ kind: 'hgv', type: types.normalHeavy, result: TestResults.PRS },
			{ kind: 'hgv', type: types.normalHeavy, result: TestResults.ABANDONED },
			{ kind: 'small-trl', type: types.normalHeavy, result: TestResults.PASS },
			{ kind: 'trl', type: types.normalHeavy, result: TestResults.FAIL },
			{ kind: 'small-trl', type: types.normalHeavy, result: TestResults.PRS },
			{ kind: 'trl', type: types.normalHeavy, result: TestResults.ABANDONED },
			{ kind: 'car-basic', type: types.basic, result: TestResults.PASS },
			{ kind: 'car-normal', type: types.normalLight, result: TestResults.FAIL },
			{ kind: 'car-basic', type: types.basic, result: TestResults.PRS, centrally: true },
			{ kind: 'car-normal', type: types.normalLight, result: TestResults.ABANDONED },
			{ kind: 'lgv-normal', type: types.normalLight, result: TestResults.PASS },
			{ kind: 'lgv-basic', type: types.basic, result: TestResults.FAIL },
			{ kind: 'lgv-normal', type: types.normalLight, result: TestResults.PRS },
			{ kind: 'lgv-basic', type: types.basicAppeal, result: TestResults.ABANDONED },
			{ kind: 'moped', type: types.moped, result: TestResults.PASS },
			{ kind: 'unbodied', type: types.unbodied, result: TestResults.FAIL },
			{ kind: 'unbodied', type: types.freeMsvaRetest, result: TestResults.PRS },
			{ kind: 'bodied', type: types.bodied, result: TestResults.ABANDONED },
		];
		for (const { kind, type, result, centrally } of creationScenarios) {
			test.describe(`${kind.toUpperCase()} ${type.name}`, () => {
				const scenario = { kind, type };
				test.use({ scenario });
				test(`creates a ${result.toUpperCase()}${centrally ? ' with documents issued centrally' : ''}`, async ({
					page,
					specialistTest,
					standards,
					testResultsApi,
				}) => {
					if (result === TestResults.ABANDONED) specialistTest.builder.abandoned();
					else if (result === TestResults.FAIL || result === TestResults.PRS) {
						specialistTest.builder.withRequiredStandards([{ ...standards[0], prs: result === TestResults.PRS }]);
						if (result === TestResults.FAIL) specialistTest.builder.withProhibition();
					}
					if (centrally) specialistTest.builder.documentsIssuedCentrally();
					const saved = await createSpecialistTest(
						new PageFactory(page),
						specialistTest.record,
						scenario,
						specialistTest.builder.build(),
						testResultsApi
					);
					if (centrally) expect(saved.testTypes[0].centralDocs).toBeUndefined();
				});
			});
		}

		const lifecycleKinds: VehicleKind[] = ['hgv', 'car-basic'];
		for (const kind of lifecycleKinds) {
			test.describe(`${kind.toUpperCase()} specialist lifecycle`, () => {
				const scenario = { kind, type: inspections[kind] };
				test.use({ scenario });

				for (const result of [TestResults.FAIL, TestResults.PASS]) {
					test(`amends ${result === TestResults.FAIL ? 'PASS to FAIL by adding' : 'FAIL to PASS by removing'} a required standard and preserves history`, async ({
						page,
						specialistTest,
						standards,
						testResultsApi,
					}) => {
						const pages = new PageFactory(page);
						if (result === TestResults.PASS) specialistTest.builder.withRequiredStandards([standards[0]]);
						const original = await testResultsApi.create(specialistTest.builder.build());
						await openTechnicalRecord(pages, specialistTest.record);
						await viewContingencyTest(pages, scenario.type.name);
						await startTestAmendment(pages);
						if (result === TestResults.PASS) {
							if (!standards[0].refCalculation)
								throw new Error('A reference is required to remove a required standard.');
							await removeRequiredStandard(pages, standards[0].refCalculation);
							specialistTest.builder.pass();
						} else {
							specialistTest.builder.withRequiredStandards([standards[0]]);
							await pages.amendTestResultPage.vehicle.fill({ euVehicleCategory: original.euVehicleCategory });
							await addRequiredStandard(pages, standards[0]);
						}
						specialistTest.builder
							.withProhibition(result === TestResults.FAIL)
							.withReason('Correct specialist inspection outcome');
						const expected = specialistTest.builder.build();
						const form = pages.amendTestResultPage;
						await form.test.fill({
							certificateNumber: result === TestResults.PASS ? expected.testTypes[0].certificateNumber : undefined,
							prohibitionIssued: expected.testTypes[0].prohibitionIssued,
							reapplicationDate: result === TestResults.FAIL ? expected.testTypes[0].reapplicationDate : undefined,
						});
						await form.notes.fill({ additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded });
						await form.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
						await submitContingencyTest(pages, 'PUT');
						const reasons = [expected.reasonForCreation ?? '', original.reasonForCreation ?? ''];
						for (const reload of [false, true]) {
							if (reload) await page.reload();
							await pages.viewTestResultPage.accordions.open();
							await verifyContingencyTest(pages, expected, reasons);
						}
						const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
						await verifySpecialistDetails(pages, expected, saved);
						expect(saved.testHistory).toHaveLength(1);
						expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(original.testTypes[0].testResult);
						expect(saved.testHistory?.[0].testTypes[0].requiredStandards ?? []).toEqual(
							original.testTypes[0].requiredStandards ?? []
						);
						await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
						await expect(pages.viewTestResultPage.result).toHaveText(
							new RegExp(original.testTypes[0].testResult ?? '', 'i')
						);
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, original, []);
						const historical = saved.testHistory?.[0];
						if (!historical) throw new Error('The original specialist test must be retained in history.');
						await verifySpecialistDetails(pages, original, historical);
					});
				}
			});
		}

		test.describe('MSVA cancellation', () => {
			const scenario: SpecialistScenario = { kind: 'unbodied', type: inspections.unbodied };
			test.use({ scenario });

			test('cancels a submitted specialist test and retains its original history', async ({
				page,
				specialistTest,
				testResultsApi,
			}) => {
				const pages = new PageFactory(page);
				const original = await testResultsApi.create(specialistTest.builder.build());
				await openTechnicalRecord(pages, specialistTest.record);
				await viewContingencyTest(pages, scenario.type.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'Specialist inspection submitted against the wrong vehicle';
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
			});
		});

		test.describe('Required-standard result calculation and validation', () => {
			const scenario: SpecialistScenario = { kind: 'car-basic', type: inspections['car-basic'] };
			test.use({ scenario });

			test('keeps a mixed repaired and unresolved inspection as FAIL', async ({
				page,
				specialistTest,
				standards,
				testResultsApi,
			}) => {
				specialistTest.builder.withRequiredStandards([{ ...standards[0], prs: true }, standards[1]]);
				await createSpecialistTest(
					new PageFactory(page),
					specialistTest.record,
					scenario,
					specialistTest.builder.build(),
					testResultsApi
				);
			});

			test('requires a certificate for PASS and a reapplication date for FAIL', async ({
				page,
				specialistTest,
				standards,
			}) => {
				const pages = new PageFactory(page);
				await selectSpecialistTest(pages, specialistTest.record, scenario.type);
				await fillSpecialistTest(pages, specialistTest.builder.build());
				await pages.createTestResultPage.test.fill({ certificateNumber: '' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('Certificate number is required');
				specialistTest.builder.withRequiredStandards([standards[0]]);
				const expected = specialistTest.builder.build();
				await fillSpecialistTest(pages, expected);
				await pages.createTestResultPage.test.fill({ reapplicationDate: '' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('Reapplication date is required');
			});
		});
	}
);
