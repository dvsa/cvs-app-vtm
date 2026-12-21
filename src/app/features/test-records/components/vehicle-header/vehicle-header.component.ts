import { TechnicalRecordService } from '@/src/app/services/technical-record/technical-record.service';
import { isTestTypeOldIvaOrMsva } from '@/src/app/store/test-records';
import { AsyncPipe, DatePipe, UpperCasePipe } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IconComponent } from '@components/icon/icon.component';
import { NumberPlateComponent } from '@components/number-plate/number-plate.component';
import { TagComponent, TagType, TagTypes } from '@components/tag/tag.component';
import { GlobalErrorService } from '@core/components/global-error/global-error.service';
import { RetrieveDocumentDirective } from '@directives/retrieve-document/retrieve-document.directive';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { VehicleType } from '@dvsa/cvs-type-definitions/types/v1/enums/vehicleType.enum.js';
import { RecallsSchema } from '@dvsa/cvs-type-definitions/types/v1/recalls';
import {
	TestResultSchema,
	TestResultTestTypeSchema,
	VehicleType as VehicleTypes,
} from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-vehicle-type';
import { FieldWarningMessageComponent } from '@forms/components/field-warning-message/field-warning-message.component';
import { DocumentType } from '@models/document-type.enum';
import { ReferenceDataResourceType } from '@models/reference-data.model';
import { RootRoutes } from '@models/routes.enum';
import {
	ADR_DESK_BASED_TEST_TYPE_IDS,
	TEST_TYPES_GROUP1_SPEC_TEST,
	TEST_TYPES_GROUP5_SPEC_TEST,
	TEST_TYPES_GROUP6_11,
	TEST_TYPES_GROUP7,
	TEST_TYPES_MSVA,
	TEST_TYPES_VTP_VTG_12,
} from '@models/testTypeId.enum';
import { V3TechRecordModel } from '@models/vehicle-tech-record.model';
import { Store } from '@ngrx/store';
import { DefaultNullOrEmpty } from '@pipes/default-null-or-empty/default-null-or-empty.pipe';
import { DigitGroupSeparatorPipe } from '@pipes/digit-group-separator/digit-group-separator.pipe';
import { RefDataDecodePipe } from '@pipes/ref-data-decode/ref-data-decode.pipe';
import { TestTypeNamePipe } from '@pipes/test-type-name/test-type-name.pipe';
import { CertificatePhotoCategory, TestResultMediaService } from '@services/documents/test-result-media.service';
import { TestRecordsService } from '@services/test-records/test-records.service';
import { techRecord } from '@store/technical-records';
import { selectAllTestTypes } from '@store/test-types/test-types.selectors';
import { Observable, map } from 'rxjs';

@Component({
	selector: 'app-vehicle-header',
	templateUrl: './vehicle-header.component.html',
	styleUrls: ['./vehicle-header.component.scss'],
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [
		IconComponent,
		FieldWarningMessageComponent,
		NumberPlateComponent,
		TagComponent,
		RetrieveDocumentDirective,
		AsyncPipe,
		UpperCasePipe,
		DatePipe,
		DefaultNullOrEmpty,
		TestTypeNamePipe,
		DigitGroupSeparatorPipe,
		RefDataDecodePipe,
	],
})
export class VehicleHeaderComponent {
	readonly isEditing = input(false);
	readonly testResult = input<TestResultSchema | null>();
	readonly testNumber = input<string | null>();
	readonly isReview = input(false);
	readonly certificateOverride = input<{ testNumber: string; notFoundMessage: string; linkText: string } | null>(null);

	store = inject(Store);
	activatedRoute = inject(ActivatedRoute);
	testRecordsService = inject(TestRecordsService);
	router = inject(Router);
	testResultMediaService = inject(TestResultMediaService);
	globalErrorService = inject(GlobalErrorService);
	technicalRecordService = inject(TechnicalRecordService);

	techRecord$ = this.store.select(techRecord);
	isTestTypeOldIvaOrMsva = this.store.selectSignal(isTestTypeOldIvaOrMsva);

	get test(): TestResultTestTypeSchema | undefined {
		const testResult = this.testResult();
		if (!testResult || !testResult.testTypes) return undefined;

		const test = testResult.testTypes.find((t) => this.testNumber() === t.testNumber) || testResult.testTypes[0];
		return test;
	}

	get selectAllTestTypes$() {
		return this.store.select(selectAllTestTypes);
	}

	combinedOdometerReading(reading: string | null | undefined, unit: string | null | undefined) {
		return `${reading ?? ''} ${(unit && (unit === 'kilometres' ? 'km' : 'mi')) ?? ''}`;
	}

	get vehicleTypes() {
		return VehicleType;
	}

	get referenceDataType() {
		return ReferenceDataResourceType;
	}

	get resultOfTest(): string | null | undefined {
		const testResult = this.testResult();
		return testResult?.testStatus === TestStatus.CANCELLED ? TestStatus.CANCELLED : testResult?.testTypes[0].testResult;
	}

	get tagType(): TagTypes {
		switch (this.resultOfTest) {
			case TestResults.PASS:
				return TagType.GREEN;
			case TestResults.PRS:
				return TagType.BLUE;
			case TestResults.FAIL:
				return TagType.RED;
			case TestStatus.CANCELLED:
				return TagType.YELLOW;
			default:
				return TagType.ORANGE;
		}
	}

	get testCode(): string | undefined {
		const testCode = this.testResult()?.testTypes[0].testCode || this.activatedRoute.snapshot?.data?.['testCode'];
		return testCode ? `(${testCode})` : '';
	}

	get recalls(): Observable<RecallsSchema | undefined> {
		return this.testRecordsService.isTestTypeGroupEditable$.pipe(
			map((editable) => (editable ? this.testResult()?.recalls : this.activatedRoute.snapshot?.data?.['recalls']))
		);
	}

	// eslint-disable-next-line @typescript-eslint/no-shadow
	getVehicleDescription(techRecord: V3TechRecordModel, vehicleType: VehicleTypes | undefined) {
		switch (vehicleType) {
			case VehicleType.TRL:
				return (techRecord as TechRecordType<typeof vehicleType>).techRecord_vehicleConfiguration ?? '';
			case VehicleType.PSV:
				return (techRecord as TechRecordType<typeof vehicleType>).techRecord_bodyMake &&
					(techRecord as TechRecordType<typeof vehicleType>).techRecord_bodyModel
					? `${(techRecord as TechRecordType<typeof vehicleType>).techRecord_bodyMake ?? ''}-${
							(techRecord as TechRecordType<typeof vehicleType>).techRecord_bodyModel ?? ''
						}`
					: '';
			case VehicleType.HGV:
				return (techRecord as TechRecordType<typeof vehicleType>).techRecord_make &&
					(techRecord as TechRecordType<typeof vehicleType>).techRecord_model
					? `${(techRecord as TechRecordType<typeof vehicleType>).techRecord_make ?? ''}-${
							(techRecord as TechRecordType<typeof vehicleType>).techRecord_model ?? ''
						}`
					: '';
			case VehicleType.MOTORCYCLE:
			case VehicleType.LGV:
			case VehicleType.CAR:
				return '';
			default:
				return 'Unknown Vehicle Type';
		}
	}

	get isADRTest(): boolean {
		return TEST_TYPES_GROUP7.includes(this.test?.testTypeId as string) || false;
	}

	get shouldShowAbandonCert() {
		const testResult = this.testResult();
		return (
			this.resultOfTest === TestResults.ABANDONED &&
			(testResult?.vehicleType === this.vehicleTypes.HGV ||
				testResult?.vehicleType === this.vehicleTypes.PSV ||
				testResult?.vehicleType === this.vehicleTypes.TRL) &&
			TEST_TYPES_VTP_VTG_12.includes(this.test?.testTypeId as string)
		);
	}

	get abandonCertDocName(): string {
		return `VT${this.testResult()?.vehicleType === this.vehicleTypes.PSV ? 'P' : 'G'}12`;
	}

	get fileAbandonCertDocName(): string {
		const prefix = this.abandonCertDocName;
		return `${prefix}_${this.testNumber()}`;
	}

	get abandonCertDocParams(): Map<string, string> {
		return new Map([['fileName', this.fileAbandonCertDocName]]);
	}

	readonly certificatePhotoCategory = computed<CertificatePhotoCategory | undefined>(() => {
		if (this.isReview()) return undefined;

		const testTypeId = this.test?.testTypeId ?? '';
		if (!TEST_TYPES_GROUP1_SPEC_TEST.includes(testTypeId) && !TEST_TYPES_GROUP5_SPEC_TEST.includes(testTypeId)) {
			return undefined;
		}

		// Specialist group 1 contains both IVA and MSVA tests.
		return TEST_TYPES_MSVA.includes(testTypeId) ? 'mac' : 'iac';
	});

	hasCertificatePhoto(test: TestResultSchema): boolean {
		return test.approvalCertificate?.some((media) => media.type === 'image') ?? false;
	}

	hasCertificatePhotoRetentionExpired(test: TestResultSchema): boolean {
		const expiry = new Date(test.testStartTimestamp);
		expiry.setFullYear(expiry.getFullYear() + 10);
		return new Date() >= expiry;
	}

	getCertificatePhotoUnavailableText(test: TestResultSchema): string {
		const reason = test.approvalCertificate?.find((media) => media.type === 'failReason')?.reason;
		if (!reason?.trim()) return 'No photo of certificate available';

		switch (reason.trim().replace(/\.$/, '').toLowerCase()) {
			case 'camera not working':
			case 'camera was not working':
				return 'No photo of certificate available – camera was not working';
			case 'failed to upload':
			case 'media failed to upload':
				return 'No photo of certificate available – media failed to upload';
			default:
				return `No photo of certificate available – ${reason}`;
		}
	}

	downloadCertificateMedia(test: TestResultSchema, category: CertificatePhotoCategory | 'vtg15') {
		this.testResultMediaService.download(test.testResultId, category).subscribe({
			error: (error) => {
				if (error instanceof HttpErrorResponse) {
					switch (error.status) {
						case HttpStatusCode.NotFound:
							this.globalErrorService.setErrors([
								{
									error:
										'Media could not be found <br>Try again later or contact the IT Service Desk if this issue keeps happening.',
									anchorLink: '',
								},
							]);
							break;
						case HttpStatusCode.InternalServerError:
							this.router.navigate([RootRoutes.ERROR]);
							break;
						default:
							// for sentry reporting
							console.error(error);
							break;
					}
				} else {
					console.error(error);
					this.globalErrorService.setErrors([
						{
							error: 'Media could not be downloaded. Try again later or contact the IT Service Desk.',
							anchorLink: '',
						},
					]);
				}
			},
		});
	}

	hasVTG15Media(): boolean {
		const media = this.testResult()?.vtg15?.media?.filter((media) => media.type !== 'failReason');
		return !!media && media.length > 0;
	}

	hasVTG15RetentionPeriodPassed(): boolean {
		const testEndTimestamp = new Date(this.testResult()?.testTypes?.[0]?.testTypeEndTimestamp || '');
		if (Number.isNaN(testEndTimestamp.getTime())) return false;
		const today = new Date();
		const target = new Date(testEndTimestamp);
		const retentionPeriodDays = 21;
		target.setDate(testEndTimestamp.getDate() + retentionPeriodDays);

		return today >= target;
	}

	getVTG15RequiredText(): string {
		const vtgRequired = this.testResult()?.vtg15?.vtg15Required;
		if (vtgRequired === null) return '-';
		if (vtgRequired) return 'Yes';
		return 'No';
	}

	getFailureToCaptureVTG15MediaReason(): string {
		const media = this.testResult()?.vtg15?.media;
		if (!media) return 'No media available';

		for (const reason of media) {
			if (reason.type === 'failReason') {
				const cleanedReason = reason.reason.trim().replace(/\.$/, '');
				if (cleanedReason.toLowerCase() === 'failed to upload') {
					return 'No media available - Media failed to upload';
				}
				return `No media available - ${reason.reason}`;
			}
		}

		return 'Reason for failure to capture media not available';
	}

	get certificateParams(): Map<string, string> {
		return new Map([
			['testNumber', this.certificateTestNumber],
			['vinNumber', this.testResult()?.vin ?? ''],
		]);
	}

	get certificateTestNumber(): string {
		return this.certificateOverride()?.testNumber ?? this.testNumber() ?? '';
	}

	canDownloadCertificate(test: TestResultSchema): boolean {
		if (this.isReview()) return false;
		if (this.isTestTypeOldIvaOrMsva()) return false; // Old IVA or MSVA tests
		const { testTypeId, testResult } = test.testTypes[0];
		if (testTypeId === '201') return false; // LEC without linked test
		if (testTypeId === '420' && testResult === TestResults.PASS) return false; // Desk-based Cat E IVA
		if (['30', '85'].includes(testTypeId)) return false; // Voluntary brake tests
		if (TEST_TYPES_GROUP7.includes(testTypeId)) return testResult === TestResults.FAIL && !!this.certificateOverride();
		if (ADR_DESK_BASED_TEST_TYPE_IDS.includes(testTypeId)) return false; // Desk-base ADR tests
		if (TEST_TYPES_GROUP1_SPEC_TEST.includes(testTypeId) && testResult !== TestResults.FAIL) return false; // IVA tests
		if (TEST_TYPES_GROUP5_SPEC_TEST.includes(testTypeId) && testResult !== TestResults.FAIL) return false; // MSVA tests
		return true;
	}

	getCertificateLinkText(test: TestResultTestTypeSchema | undefined): string | null | undefined {
		if (!test) return null;
		const { certificateNumber, testTypeId, testNumber } = test;
		if (TEST_TYPES_GROUP6_11.includes(testTypeId)) return testNumber; // For roadworthiness tests, use testNumber
		return certificateNumber;
	}

	protected readonly VehicleTypes = VehicleType;
	protected readonly DocumentType = DocumentType;
}
