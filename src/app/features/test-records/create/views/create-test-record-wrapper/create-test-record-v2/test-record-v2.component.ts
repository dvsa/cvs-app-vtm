import { BannerComponent } from '@/src/app/components/banner/banner.component';
import { ButtonGroupComponent } from '@/src/app/components/button-group/button-group.component';
import { ButtonComponent } from '@/src/app/components/button/button.component';
import { GlobalError } from '@/src/app/core/components/global-error/global-error.interface';
import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { GlobalWarning } from '@/src/app/core/components/global-warning/global-warning.interface';
import { GlobalWarningService } from '@/src/app/core/components/global-warning/global-warning.service';
import { ResultOfTestService } from '@/src/app/services/result-of-test/result-of-test.service';
import { TechnicalRecordService } from '@/src/app/services/technical-record/technical-record.service';
import { TestTypeService } from '@/src/app/services/test-type/test-type.service';
import { TestService } from '@/src/app/services/test/test.service';
import { UserService } from '@/src/app/services/user-service/user-service';
import { selectQueryParam, selectRouteNestedParams } from '@/src/app/store/router/router.selectors';
import { techRecord } from '@/src/app/store/technical-records';
import {
	cleanTestResultPayload,
	editingTestResultV2,
	patchEditingTestResult,
	selectRecallsState,
	testResultInEdit,
	toEditOrNotToEdit,
} from '@/src/app/store/test-records';
import { selectTestType } from '@/src/app/store/test-types/test-types.selectors';
import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import {
	ChangeDetectionStrategy,
	Component,
	DOCUMENT,
	DestroyRef,
	Injector,
	OnInit,
	Signal,
	computed,
	inject,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { AccordionControlComponent } from '@components/accordion-control/accordion-control.component';
import { AccordionComponent } from '@components/accordion/accordion.component';
import { RoleRequiredDirective } from '@directives/app-role-required/app-role-required.directive';
import { RetrieveDocumentDirective } from '@directives/retrieve-document/retrieve-document.directive';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TestAmendmentHistoryComponent } from '@features/test-records/amend/components/test-amendment-history/test-amendment-history.component';
import { CustomDefectsComponent } from '@features/test-records/custom-sections/custom-defects/custom-defects.component';
import { DefectsComponent } from '@features/test-records/custom-sections/defects/defects.component';
import { EmissionsComponent } from '@features/test-records/custom-sections/emissions/emissions.component';
import { NotesComponent } from '@features/test-records/custom-sections/notes/notes.component';
import { ReasonForCreationComponent } from '@features/test-records/custom-sections/reason-for-creation/reason-for-creation.component';
import { RequiredStandardsComponent } from '@features/test-records/custom-sections/required-standards/required-standards.component';
import { SeatbeltsComponent } from '@features/test-records/custom-sections/seatbelts/seatbelts.component';
import { TestComponent } from '@features/test-records/custom-sections/test/test.component';
import { VehicleComponent } from '@features/test-records/custom-sections/vehicle/vehicle.component';
import { VisitComponent } from '@features/test-records/custom-sections/visit/visit.component';
import { WeightsComponent } from '@features/test-records/custom-sections/weights/weights.component';
import { DocumentType } from '@models/document-type.enum';
import { Modes } from '@models/modes.enum';
import { Roles } from '@models/roles.enum';
import { TypeOfTest } from '@models/test-results/typeOfTest.enum';
import { StatusCodes, VehicleTypes } from '@models/vehicle-tech-record.model';
import { Actions } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { TestRecordsService } from '@services/test-records/test-records.service';
import { Observable, debounceTime } from 'rxjs';
import { VehicleHeaderComponent } from '../../../../components/vehicle-header/vehicle-header.component';
import { AbandonComponent } from '../../../../custom-sections/abandon/abandon.component';
@Component({
	selector: 'app-test-record-v2',
	templateUrl: './test-record-v2.component.html',
	styleUrls: ['./test-record-v2.component.scss'],
	imports: [
		ReasonForCreationComponent,
		AccordionControlComponent,
		AccordionComponent,
		NgTemplateOutlet,
		DefectsComponent,
		NotesComponent,
		VisitComponent,
		VehicleComponent,
		TestComponent,
		ButtonGroupComponent,
		ButtonComponent,
		VehicleHeaderComponent,
		BannerComponent,
		AbandonComponent,
		AsyncPipe,
		RoleRequiredDirective,
		TestAmendmentHistoryComponent,
		SeatbeltsComponent,
		RequiredStandardsComponent,
		CustomDefectsComponent,
		WeightsComponent,
		EmissionsComponent,
		RetrieveDocumentDirective,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TestRecordV2Component implements OnInit {
	store = inject(Store);
	destroyRef = inject(DestroyRef);
	private readonly injector = inject(Injector);
	router = inject(Router);
	route = inject(ActivatedRoute);
	testService = inject(TestService);
	testRecordService = inject(TestRecordsService);
	techRecordService = inject(TechnicalRecordService);
	globalErrorService = inject(GlobalErrorService);
	globalWarningService = inject(GlobalWarningService);
	resultOfTestService = inject(ResultOfTestService);
	titleService = inject(Title);
	actions$ = inject(Actions);
	document = inject(DOCUMENT);
	userService = inject(UserService);
	testTypeService = inject(TestTypeService);

	form = this.testService.form;
	model = this.testService.model;

	techRecord = this.store.selectSignal(techRecord);
	testResultInEdit = this.store.selectSignal(testResultInEdit);
	testResult = this.store.selectSignal(toEditOrNotToEdit);
	testTypeId = this.store.selectSignal(selectQueryParam('testType')) as Signal<string>;
	testType = computed(() => this.store.selectSignal(selectTestType(this.testTypeId()))());
	routeParams = this.store.selectSignal(selectRouteNestedParams);
	testNumber = computed(() => this.routeParams()['testNumber']);
	readonly adrCertificate = computed(() => {
		const test = this.testResult()?.testTypes[0];
		const adrFail = test?.adrFail;
		if (
			this.testService.mode() !== Modes.VIEW ||
			!this.testService.isGroup7() ||
			test?.testResult !== TestResults.FAIL ||
			(!adrFail?.isRwtStandardFailure && !adrFail?.isPart9Failure)
		) {
			return null;
		}
		return { testNumber: test.testNumber ?? this.testNumber() ?? '' };
	});
	readonly adrCertificateParams = computed(
		() =>
			new Map([
				['testNumber', this.adrCertificate()?.testNumber ?? ''],
				['vinNumber', this.testResult()?.vin ?? ''],
			])
	);
	protected readonly DocumentType = DocumentType;

	private handleFormChanges(): void {
		// Debounce the live store mirror so rapid typing does not push a new editing test result
		// (and re-render every section) on every keystroke. Explicit actions flush synchronously.
		// Only mirror while a test result is being edited, so resetting the form never writes its initial value into the store.
		toObservable(this.testService.value, { injector: this.injector })
			.pipe(debounceTime(100), takeUntilDestroyed(this.destroyRef))
			.subscribe(() => {
				const mode = this.testService.mode();
				if ((mode === Modes.EDIT || mode === Modes.AMEND) && this.testResultInEdit()) {
					this.flushFormToStore();
				}
			});
	}

	/** Immediately mirror the form into the store editing test result (flushes any pending debounced change). */
	private flushFormToStore(): void {
		this.testRecordService.updateEditingTestResult(this.testService.value());
	}

	private handleMissingTestResult(): void {
		if (this.testService.mode() === Modes.SUMMARY || this.testService.mode() === Modes.EDIT) {
			this.testRecordService.editingTestResult$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((testResult) => {
				if (!testResult && !this.router.currentNavigation()) {
					this.router.navigate(['../../..'], { relativeTo: this.route.parent });
				}
			});
		}
	}

	private loadEditingTestResult(): void {
		if (!(this.testService.mode() === Modes.AMEND || this.testService.mode() === Modes.VIEW)) return;

		const testResult = this.testResult();
		const testResultInEdit = this.testResultInEdit();
		const testTypeId = this.testTypeId();

		// Copy viewable test result into editing test result
		if (!testResultInEdit && testResult) {
			if (this.testService.mode() === Modes.AMEND) {
				testResult.reasonForCreation = ''; // clear reason for creation when amending.
			}
			this.store.dispatch(editingTestResultV2({ testTypeId: testResult.testTypes[0].testTypeId }));
			this.testService.patch(testResult);
		}

		if (testTypeId && testTypeId !== testResult?.testTypes[0].testTypeId) {
			this.testRecordService.testTypeChange(testTypeId);
			this.applyTestTypeChange(testResult, testTypeId);
		}
	}

	private applyTestTypeChange(testResult: TestResultSchema | undefined, testTypeId: string): void {
		if (!testResult) return;

		this.testService.patch(testResult);
		const testTypeName = this.testType()?.name;
		this.testService.patch({
			testTypes: [testTypeName ? { testTypeId, testTypeName, name: testTypeName } : { testTypeId }],
		});
		this.flushFormToStore();
	}

	ngOnInit(): void {
		this.testService.isAbandoning.set(false); // the flag is held on a root service, so clear it per test
		if (this.testService.initialMode() === Modes.EDIT && this.testTypeId()) {
			this.testRecordService.contingencyTestTypeSelected(this.testTypeId());
		}
		this.prepopulateForm();
		this.applyPrefetchedRecalls();
		this.handleFormChanges();
		this.handleMissingTestResult();
		this.loadEditingTestResult();
	}

	private applyPrefetchedRecalls(): void {
		if (this.testService.initialMode() !== Modes.EDIT) return;

		const recallsState = this.store.selectSignal(selectRecallsState)();
		if (!recallsState.recalls || recallsState.vin !== this.techRecord()?.vin) return;

		this.testService.patch({ recalls: recallsState.recalls });
		this.store.dispatch(patchEditingTestResult({ testResult: { recalls: recallsState.recalls } }));
	}

	prepopulateForm(): void {
		const testResult = this.testResult();
		if (!testResult) return;

		this.testService.patch(testResult);
		const typeOfTest = this.testType()?.typeOfTest ?? testResult.typeOfTest ?? TypeOfTest.CONTINGENCY;
		if (
			this.testService.isCreateFlow() &&
			typeOfTest === TypeOfTest.CONTINGENCY &&
			!testResult.testTypes[0]?.testResult
		) {
			this.testService.testType.testResult().value.set(TestResults.PASS);
		}
		this.form().reset();

		if (this.testService.mode() === Modes.CREATE) {
			this.testService.patch({
				testTypes: [
					{ testTypeId: this.testType()?.id, testTypeName: this.testType()?.name, name: this.testType()?.name },
				],
			});
		}
	}

	private setGlobalErrors(errors: GlobalError[]): void {
		for (const error of errors) {
			if (
				error.anchorLink === 'adrFail' &&
				error.error === 'Enter an explanation into the documentation, declarations or vehicle sections'
			) {
				error.error = 'Enter explanation for why it does not comply with the requirements';
				error.anchorLink = 'part9DocumentationNotes';
			}
			if (
				error.anchorLink === 'part9DocumentationNotes' ||
				error.anchorLink === 'part9DeclarationsNotes' ||
				error.anchorLink === 'part9VehicleNotes'
			) {
				error.accordion = 'test';
			}
		}
		// Like the dynamic form, COIF custom defect errors are listed after the rest of the page's errors.
		const customDefectsLast = this.testService.isSpecialistGroup2();
		errors.sort((a, b) => {
			if (customDefectsLast) {
				const defectA = TestRecordV2Component.isCustomDefectError(a);
				const defectB = TestRecordV2Component.isCustomDefectError(b);
				if (defectA !== defectB) return defectA ? 1 : -1;
			}

			const elA = a.anchorLink ? this.document.getElementById(a.anchorLink) : null;
			const elB = b.anchorLink ? this.document.getElementById(b.anchorLink) : null;

			if (!elA && !elB) return 0;
			if (!elA) return 1;
			if (!elB) return -1;

			const position = elA.compareDocumentPosition(elB);

			if (TestRecordV2Component.hasDocumentPosition(position, Node.DOCUMENT_POSITION_FOLLOWING)) return -1;
			if (TestRecordV2Component.hasDocumentPosition(position, Node.DOCUMENT_POSITION_PRECEDING)) return 1;

			return 0;
		});

		this.globalErrorService.setErrors(errors);
	}

	private static isCustomDefectError(error: GlobalError): boolean {
		return /^(referenceNumber|defectName|defectNotes)-\d+$/.test(error.anchorLink ?? '');
	}

	private static hasDocumentPosition(position: number, flag: number): boolean {
		// the single `&` is a bitwise operator for comparing values
		return (position & flag) !== 0;
	}

	onReview(): void {
		this.testService.isAbandoning.set(false);
		this.form().markAsTouched();
		this.flushFormToStore(); // ensure the store has the latest form value before the summary view reads it

		const errors = this.globalErrorService.extractSignalFormErrors(this.form, (field) =>
			this.testService.errorAnchor(field)
		);

		if (errors.length === 0) {
			this.testService.mode.set(Modes.SUMMARY);
			this.setProvisionalWarning();
			return;
		}

		this.setGlobalErrors(errors);
	}

	onCancel(mode: Modes | null): void {
		this.titleService.setTitle('Test details - Vehicle Testing Management');
		this.globalWarningService.clearWarnings();
		// The errors belong to the page being left behind, so they must not follow the user back.
		this.globalErrorService.clearErrors();
		// Backing out of the abandon flow restores the validation that is skipped while abandoning.
		// The mode change below drops the abandon-only validation.
		if (this.testService.mode() === Modes.ABANDON) {
			this.testService.isAbandoning.set(false);
		}
		this.testService.mode.set(mode);
	}

	private setProvisionalWarning(): void {
		if (
			this.techRecord()?.techRecord_statusCode === StatusCodes.PROVISIONAL &&
			this.validateUpdateStatus(this.model().testTypes[0]?.testResult as TestResults | null, this.testTypeId())
		) {
			const warnings: GlobalWarning[] = [
				{
					warning:
						'This test will update the tech record to current, if the page is showing as provisional then refresh the page',
				},
			];
			this.globalWarningService.setWarnings(warnings);
		}
	}

	private validateUpdateStatus(testResult: TestResults | null, testTypeId: string): boolean {
		return (
			(testResult === TestResults.PASS || testResult === TestResults.PRS) &&
			(this.testTypeService.isTestTypeFirstTest(testTypeId) ||
				this.testTypeService.isTestTypeNotifiableAlteration(testTypeId) ||
				this.testTypeService.isTestTypeCOIF(testTypeId) ||
				this.testTypeService.isTestTypeIVA(testTypeId))
		);
	}

	onSubmit(): void {
		if (this.testService.initialMode() === Modes.EDIT) {
			return this.createTestResult();
		}

		this.amendTestResult();
	}

	createTestResult(): void {
		const value = cleanTestResultPayload({ ...this.testResult() } as TestResultSchema);
		if (!value) return;

		this.testRecordService.createTestResult(value);
	}

	amendTestResult(): void {
		const testResult = this.testResult();

		const value = cleanTestResultPayload({
			...testResult,
			contingencyTestNumber: testResult?.contingencyTestNumber || undefined,
			lastUpdatedByName: this.userService.user().name,
			lastUpdatedByEmailAddress: this.userService.userEmail(),
			lastUpdatedById: this.userService.user().oid,
			lastUpdatedAt: new Date().toISOString(),
		} as TestResultSchema);

		if (!value) return;

		this.populateDefectMedia(value);
		this.testRecordService.updateTestResult(value);
	}

	populateDefectMedia(testResult: TestResultSchema): void {
		const defects = testResult.testTypes[0].defects;
		if (Array.isArray(defects) && defects.length > 0) {
			for (const defect of defects) {
				if (!defect.media) {
					defect.media = [{ type: 'failReason', path: ' ', reason: 'Contingency test' }];
				}
			}
		}
	}

	onMarkAsAbandoned(): void {
		this.form().markAsTouched();
		this.flushFormToStore(); // capture any pending debounced change before leaving edit mode

		// Flag the abandonment before validating, so the sections skip the validation that only applies
		// to a test that is being completed (e.g. seatbelt check).
		this.testService.isAbandoning.set(true);

		const errors = this.globalErrorService.extractSignalFormErrors(this.form, (field) =>
			this.testService.errorAnchor(field)
		);

		if (errors.length === 0) {
			this.titleService.setTitle('Test abandoned reason - Vehicle Testing Management');
			this.form().reset();
			this.testService.mode.set(Modes.ABANDON);
			return;
		}

		// Keep inline validation consistent with the abandonment errors until the user chooses Review.
		this.setGlobalErrors(errors);
	}

	onAbandon(): void {
		this.testService.testType.reasonForAbandoning().markAsTouched();
		this.testService.testType.additionalCommentsForAbandon().markAsTouched();

		const errors = this.globalErrorService.extractSignalFormErrors(this.form, (field) =>
			this.testService.errorAnchor(field)
		);

		if (errors.length === 0) {
			this.flushFormToStore();
			this.resultOfTestService.toggleAbandoned(TestResults.ABANDONED);
			this.onSubmit();
			return;
		}

		this.setGlobalErrors(errors);
	}

	onConfirmCancel() {
		this.router.navigate(['../..'], { relativeTo: this.route.parent });
	}

	get roles(): typeof Roles {
		return Roles;
	}

	get statuses(): typeof TestStatus {
		return TestStatus;
	}

	get isTestTypeGroupEditable$(): Observable<boolean> {
		return this.testRecordService.isTestTypeGroupEditable$;
	}

	shouldShowSpecialistSectionsAfterTest(): boolean {
		// Matches the original DFS template order, where LGV/car/motorcycle show Required Standards
		// and Additional Defects straight after Test, and PSV/HGV/TRL show them after Notes.
		const vehicleType = this.testResult()?.vehicleType;
		return (
			vehicleType === VehicleTypes.LGV || vehicleType === VehicleTypes.CAR || vehicleType === VehicleTypes.MOTORCYCLE
		);
	}

	protected readonly Modes = Modes;
	protected readonly VehicleTypes = VehicleTypes;
}
