import { randomInt, randomUUID } from 'node:crypto';
import { OdometerReadingUnits } from '@dvsa/cvs-type-definitions/types/v1/enums/odometerReadingUnits.enum.js';
import { TestSources } from '@dvsa/cvs-type-definitions/types/v1/enums/sources.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';

export type ContingencyVehicle = TechRecordType<'psv' | 'hgv' | 'trl', 'put'>;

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
				code: vehicle.techRecord_vehicleType === 'psv' ? '2' : trailer ? 't' : 'v',
				description: vehicle.techRecord_vehicleClass_description,
			},
			vehicleConfiguration: vehicle.techRecord_vehicleConfiguration,
			noOfAxles: vehicle.techRecord_noOfAxles,
			vehicleSize: vehicle.techRecord_vehicleType === 'psv' ? (vehicle.techRecord_vehicleSize ?? undefined) : undefined,
			numberOfSeats:
				vehicle.techRecord_vehicleType === 'psv'
					? (vehicle.techRecord_seatsLowerDeck ?? 0) + (vehicle.techRecord_seatsUpperDeck ?? 0)
					: undefined,
			numberOfWheelsDriven: null,
			countryOfRegistration: 'gb',
			euVehicleCategory:
				vehicle.techRecord_vehicleType === 'psv'
					? EUVehicleCategory.M3
					: trailer
						? EUVehicleCategory.O4
						: EUVehicleCategory.N3,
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
