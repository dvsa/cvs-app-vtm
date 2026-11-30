import { randomInt, randomUUID } from 'node:crypto';
import { OdometerReadingUnits } from '@dvsa/cvs-type-definitions/types/v1/enums/odometerReadingUnits.enum.js';
import { TestSources } from '@dvsa/cvs-type-definitions/types/v1/enums/sources.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { VehicleClassDescription } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/vehicleClassDescription.enum.js';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { TechnicalRecord } from '../page-objects/technical-record/technical-record.page';

export type ContingencyVehicle = TechnicalRecord;

export class ContingencyTestBuilder {
	protected record: TestResultSchema;

	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		if (!vehicle.techRecord_noOfAxles || !vehicle.techRecord_vehicleConfiguration) {
			throw new Error('Contingency tests require a testable vehicle.');
		}
		if (vehicle.vin !== reference.vin) throw new Error('Test vehicle must match the created technical record.');
		const trailer = vehicle.techRecord_vehicleType === 'trl';
		const vehicleType = vehicle.techRecord_vehicleType;
		const description =
			'techRecord_vehicleClass_description' in vehicle
				? vehicle.techRecord_vehicleClass_description
				: vehicleType === 'lgv'
					? VehicleClassDescription.MOTClass7
					: VehicleClassDescription.MOTClass4;
		const motorcycleClass =
			description === VehicleClassDescription.MotorbikesUpTo200cc
				? '1'
				: description === VehicleClassDescription._3Wheelers
					? '3'
					: '2';
		if (trailer ? !vehicle.trailerId : !vehicle.primaryVrm) {
			throw new Error('Contingency tests require a VRM or trailer ID.');
		}
		const end = new Date();
		end.setUTCDate(end.getUTCDate() - 1);
		end.setUTCSeconds(0, 0);
		const start = new Date(end.getTime() - 20 * 60_000).toISOString();
		this.record = {
			testResultId: randomUUID(),
			systemNumber: reference.systemNumber,
			vin: reference.vin,
			vrm: trailer ? undefined : (vehicle.primaryVrm ?? undefined),
			trailerId: trailer ? vehicle.trailerId : undefined,
			vehicleType: vehicle.techRecord_vehicleType,
			vehicleClass: {
				code: { psv: '2', hgv: 'v', trl: 't', lgv: '7', car: '4', motorcycle: motorcycleClass }[vehicleType],
				description,
			},
			vehicleSubclass:
				'techRecord_vehicleSubclass' in vehicle ? (vehicle.techRecord_vehicleSubclass ?? undefined) : undefined,
			vehicleConfiguration: vehicle.techRecord_vehicleConfiguration,
			noOfAxles: vehicle.techRecord_noOfAxles,
			vehicleSize: vehicle.techRecord_vehicleType === 'psv' ? (vehicle.techRecord_vehicleSize ?? undefined) : undefined,
			numberOfSeats:
				vehicle.techRecord_vehicleType === 'psv'
					? (vehicle.techRecord_seatsLowerDeck ?? 0) + (vehicle.techRecord_seatsUpperDeck ?? 0)
					: undefined,
			numberOfWheelsDriven:
				'techRecord_numberOfWheelsDriven' in vehicle ? (vehicle.techRecord_numberOfWheelsDriven ?? null) : null,
			countryOfRegistration: 'gb',
			euVehicleCategory:
				vehicle.techRecord_euVehicleCategory ??
				{
					psv: EUVehicleCategory.M3,
					hgv: EUVehicleCategory.N3,
					trl: EUVehicleCategory.O4,
					lgv: EUVehicleCategory.N1,
					car: EUVehicleCategory.M1,
					motorcycle: EUVehicleCategory.L3E,
				}[vehicleType],
			odometerReading: trailer ? undefined : 12345,
			odometerReadingUnits: trailer ? undefined : OdometerReadingUnits.KILOMETRES,
			preparerId: null,
			preparerName: null,
			testStartTimestamp: start,
			testEndTimestamp: end.toISOString(),
			testStatus: TestStatus.SUBMITTED,
			reasonForCancellation: null,
			reasonForCreation: 'Contingency test regression',
			createdByName: visit.testerName ?? undefined,
			createdById: visit.testerStaffId,
			createdByEmailAddress: visit.testerEmailAddress ?? undefined,
			contingencyTestNumber: String(randomInt(10_000_000, 100_000_000)),
			typeOfTest: TypeOfTest.CONTINGENCY,
			source: TestSources.VTM,
			...visit,
			testTypes: [
				{
					testTypeId: testType.id,
					name: testType.name,
					testTypeName: testType.name,
					testTypeStartTimestamp: start,
					testTypeEndTimestamp: end.toISOString(),
					testResult: TestResults.PASS,
					prohibitionIssued: false,
					certificateNumber: null,
					secondaryCertificateNumber: null,
					reasonForAbandoning: null,
					additionalCommentsForAbandon: null,
					additionalNotesRecorded: 'Contingency regression',
					...(vehicle.techRecord_vehicleType === 'psv'
						? {
								seatbeltInstallationCheckDate: null,
								numberOfSeatbeltsFitted: null,
								lastSeatbeltInstallationCheckDate: null,
							}
						: {}),
					defects: [],
					customDefects: [],
				},
			],
		};
	}

	fail(): this {
		this.record.testTypes[0].testResult = TestResults.FAIL;
		return this;
	}

	withProhibition(issued = true): this {
		this.record.testTypes[0].prohibitionIssued = issued;
		return this;
	}

	withReason(reason: string): this {
		this.record.reasonForCreation = reason;
		return this;
	}

	withNotes(notes: string): this {
		this.record.testTypes[0].additionalNotesRecorded = notes;
		return this;
	}

	abandoned(): this {
		this.record.testTypes[0].testResult = TestResults.ABANDONED;
		this.record.testTypes[0].reasonForAbandoning =
			'Current Health and Safety legislation cannot be met in testing the vehicle';
		this.record.testTypes[0].additionalCommentsForAbandon = 'Presenter unable to provide safe access to the vehicle';
		return this;
	}

	build(): TestResultSchema {
		return structuredClone(this.record);
	}
}
