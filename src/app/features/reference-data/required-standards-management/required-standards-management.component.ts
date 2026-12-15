import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonGroupComponent } from '@components/button-group/button-group.component';
import { ButtonComponent } from '@components/button/button.component';
import { RoleRequiredDirective } from '@directives/app-role-required/app-role-required.directive';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { GovukCheckboxGroupComponent } from '@forms/components/govuk-checkbox-group/govuk-checkbox-group.component';
import { GovukFormGroupCheckboxComponent } from '@forms/components/govuk-form-group-checkbox/govuk-form-group-checkbox.component';
import { GovukFormGroupInputComponent } from '@forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupTextareaComponent } from '@forms/components/govuk-form-group-textarea/govuk-form-group-textarea.component';
import { Roles } from '@models/roles.enum';
import { Observable, Subscription, TimeoutError, combineLatest, finalize, startWith } from 'rxjs';
import {
	ManagedSection,
	ManagedStandard,
	RequiredStandardsManagementService,
	StandardPayload,
} from './required-standards-management.service';

type Mode =
	| 'sections'
	| 'section-create'
	| 'section-amend'
	| 'section-delete'
	| 'sections-deleted'
	| 'standards'
	| 'standard-create'
	| 'standard-amend'
	| 'standard-delete'
	| 'standards-deleted';

@Component({
	selector: 'app-required-standards-management',
	templateUrl: './required-standards-management.component.html',
	styleUrl: './required-standards-management.component.scss',
	imports: [
		ReactiveFormsModule,
		RouterLink,
		RoleRequiredDirective,
		ButtonComponent,
		ButtonGroupComponent,
		GovukCheckboxGroupComponent,
		GovukFormGroupInputComponent,
		GovukFormGroupTextareaComponent,
		GovukFormGroupCheckboxComponent,
	],
})
export class RequiredStandardsManagementComponent {
	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);
	private readonly api = inject(RequiredStandardsManagementService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly fb = inject(FormBuilder);
	private request?: Subscription;
	readonly roles = Roles;
	readonly mode: Mode = this.route.snapshot.data['mode'];
	readonly base = '/reference-data/required-standards';
	readonly categories = Object.values(EUVehicleCategory).map((value) => ({ value, label: value.toUpperCase() }));
	readonly categoryOptions = [...this.categories]
		.sort((current, next) => current.value.localeCompare(next.value))
		.map((option) => ({ ...option, group: option.label[0] }));
	readonly search = this.fb.nonNullable.control('');
	readonly activeSearch = signal('');
	readonly sections = signal<ManagedSection[]>([]);
	readonly loading = signal(false);
	readonly error = signal('');
	readonly retryable = signal(false);
	readonly saving = signal(false);
	readonly uncertain = signal(false);
	readonly formError = signal('');
	readonly section = signal<ManagedSection | undefined>(undefined);
	readonly standard = signal<ManagedStandard | undefined>(undefined);
	category = '';
	sectionNumber = '';
	ref = '';

	readonly sectionForm = this.fb.group({
		euVehicleCategories: this.fb.nonNullable.control<string[]>([]),
		sectionNumber: this.fb.nonNullable.control(''),
		sectionDescription: this.fb.nonNullable.control(''),
	});
	readonly standardForm = this.fb.group({
		euVehicleCategories: this.fb.nonNullable.control<string[]>([]),
		rsNumber: this.fb.nonNullable.control(''),
		requiredStandard: this.fb.nonNullable.control(''),
		refCalculation: this.fb.nonNullable.control(''),
		additionalInfo: this.fb.nonNullable.control(false),
		basicInspection: this.fb.nonNullable.control(false),
		normalInspection: this.fb.nonNullable.control(false),
	});

	constructor() {
		combineLatest([
			this.route.paramMap,
			this.standardForm.controls.rsNumber.valueChanges.pipe(startWith(this.standardForm.controls.rsNumber.value)),
		])
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(([params, rsNumber]) => {
				const sectionNumber = this.section()?.sectionNumber ?? params.get('sectionNumber');
				const number = rsNumber?.trim();
				this.standardForm.controls.refCalculation.setValue(sectionNumber && number ? `${sectionNumber}.${number}` : '');
			});
		combineLatest([this.route.paramMap, this.route.queryParamMap])
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(([params, query]) => {
				this.request?.unsubscribe();
				this.loading.set(false);
				this.error.set('');
				this.formError.set('');
				this.uncertain.set(false);
				this.retryable.set(false);
				this.category = params.get('category') ?? query.get('category') ?? '';
				this.sectionNumber = params.get('sectionNumber') ?? '';
				this.ref = params.get('ref') ?? '';
				if (this.mode === 'section-create') {
					if (this.category && !this.categories.some(({ value }) => value === this.category)) {
						this.error.set('The vehicle category is not recognised.');
						return;
					}
					this.sectionForm.controls.euVehicleCategories.setValue(this.category ? [this.category] : []);
					return;
				}
				if (this.mode === 'sections-deleted' || this.mode === 'standards-deleted') return;
				if (this.category && this.category !== 'all' && !this.categories.some(({ value }) => value === this.category)) {
					this.error.set('The vehicle category is not recognised.');
					return;
				}
				this.load();
			});
	}

	load() {
		this.error.set('');
		this.retryable.set(false);
		this.sections.set([]);
		this.section.set(undefined);
		this.standard.set(undefined);
		this.loading.set(true);
		this.request?.unsubscribe();
		this.request = this.api
			.list()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (data) => {
					this.loading.set(false);
					const sections = [...data].sort((a, b) =>
						a.sectionNumber.localeCompare(b.sectionNumber, 'en', { numeric: true })
					);
					this.sections.set(sections);
					if (!this.sectionNumber) return;
					const query = this.route.snapshot.queryParamMap;
					const matches = sections.filter((item) =>
						query.has('sectionId')
							? item.sectionId === query.get('sectionId')
							: item.sectionNumber === this.sectionNumber &&
								(query.has('description')
									? item.sectionDescription === query.get('description')
									: this.category === 'all' || item.euVehicleCategories.includes(this.category))
					);
					if (matches.length !== 1) {
						this.error.set(
							matches.length
								? 'This section number is ambiguous. Select the section from the list.'
								: 'The section was not found in the available taxonomy.'
						);
						return;
					}
					const section = matches[0];
					this.section.set(section);
					this.sectionNumber = section.sectionNumber;
					this.sectionForm.setValue({
						euVehicleCategories: section.euVehicleCategories,
						sectionNumber: section.sectionNumber,
						sectionDescription: section.sectionDescription,
					});
					if (!this.ref) return;
					const standards = section.requiredStandards.filter((item) =>
						query.has('standardId')
							? item.standardId === query.get('standardId')
							: item.refCalculation === this.ref &&
								(this.category === 'all' || item.euVehicleCategories.includes(this.category))
					);
					if (standards.length !== 1) {
						this.error.set(
							standards.length
								? 'This reference is ambiguous within the section.'
								: 'The required standard was not found in the available taxonomy.'
						);
						return;
					}
					const standard = standards[0];
					this.standard.set(standard);
					this.standardForm.patchValue({
						euVehicleCategories: standard.euVehicleCategories,
						rsNumber: String(standard.rsNumber),
						requiredStandard: standard.requiredStandard,
						additionalInfo: standard.additionalInfo,
						basicInspection: standard.inspectionTypes.includes('basic'),
						normalInspection: standard.inspectionTypes.includes('normal'),
					});
				},
				error: () => {
					this.loading.set(false);
					this.retryable.set(true);
					this.error.set('Required standards could not be loaded. Please try again.');
				},
			});
	}

	filterSections() {
		const term = this.activeSearch().trim().toLowerCase();
		return this.sections().filter((section) =>
			`${section.sectionNumber} ${section.sectionDescription} ${section.euVehicleCategories.join(' ')}`
				.toLowerCase()
				.includes(term)
		);
	}

	filterStandards() {
		const term = this.activeSearch().trim().toLowerCase();
		return (this.section()?.requiredStandards ?? []).filter((item) => {
			const inspections = item.inspectionTypes.length ? item.inspectionTypes : ['basic', 'normal'];
			return `${item.rsNumber} ${item.requiredStandard} ${item.refCalculation} ${item.euVehicleCategories.join(' ')} ${inspections.join(' ')} ${this.inspectionLabels(item)}`
				.toLowerCase()
				.includes(term);
		});
	}

	categoryLabels(item: ManagedSection | ManagedStandard) {
		return item.euVehicleCategories.map((category) => category.toUpperCase()).join(', ');
	}

	inspectionLabels(standard: ManagedStandard) {
		const basic = standard.inspectionTypes.includes('basic');
		const normal = standard.inspectionTypes.includes('normal');
		return basic === normal ? 'Both' : basic ? 'Basic' : 'Normal';
	}

	sectionQuery(section = this.section()) {
		return { description: section?.sectionDescription, sectionId: section?.sectionId };
	}

	standardQuery(standard: ManagedStandard) {
		return { ...this.sectionQuery(), standardId: standard.standardId };
	}

	sectionLink(sectionNumber = this.sectionNumber) {
		return [this.base, 'all', sectionNumber];
	}

	private validCategories(categories: string[]) {
		return (
			categories.length > 0 &&
			new Set(categories).size === categories.length &&
			categories.every((category) => this.categories.some(({ value }) => value === category))
		);
	}

	saveSection() {
		const body = this.sectionForm.getRawValue();
		if (
			!body.sectionNumber?.trim() ||
			!body.sectionDescription?.trim() ||
			!this.validCategories(body.euVehicleCategories)
		) {
			this.formError.set('Enter a section number and description, and select at least one EU vehicle category.');
			return;
		}
		const section = this.section();
		if (this.mode === 'section-amend' && !section?.sectionId) {
			this.formError.set('The section ID is unavailable. Reload the page and try again.');
			return;
		}
		const request =
			this.mode === 'section-create' ? this.api.createSection(body) : this.api.updateSection(section!.sectionId, body);
		this.mutate(request, () => this.router.navigate([this.base]));
	}

	saveStandard() {
		const section = this.section();
		const standard = this.standard();
		if (!section?.sectionId || (this.mode === 'standard-amend' && !standard?.standardId)) {
			this.formError.set('The section or standard ID is unavailable. Reload the page and try again.');
			return;
		}
		const value = this.standardForm.getRawValue();
		const number = String(value.rsNumber ?? '').trim();
		const rsNumber = Number(number);
		if (
			!/^\d+$/.test(number) ||
			!Number.isSafeInteger(rsNumber) ||
			rsNumber < 1 ||
			!value.requiredStandard?.trim() ||
			!this.validCategories(value.euVehicleCategories)
		) {
			this.formError.set(
				'Enter a positive whole reference number and required standard, and select at least one EU vehicle category.'
			);
			return;
		}
		const inspectionTypes: StandardPayload['inspectionTypes'] = [];
		if (value.basicInspection) inspectionTypes.push('basic');
		if (value.normalInspection) inspectionTypes.push('normal');
		const body: StandardPayload = {
			rsNumber,
			refCalculation:
				this.mode === 'standard-amend' && standard?.rsNumber === rsNumber
					? standard.refCalculation
					: `${section.sectionNumber}.${number}`,
			requiredStandard: value.requiredStandard,
			additionalInfo: value.additionalInfo,
			inspectionTypes,
			euVehicleCategories: value.euVehicleCategories,
		};
		const request =
			this.mode === 'standard-create'
				? this.api.createStandard(section.sectionId, body)
				: this.api.updateStandard(section.sectionId, standard!.standardId, body);
		this.mutate(request, () =>
			this.router.navigate(this.sectionLink(section.sectionNumber), { queryParams: this.sectionQuery(section) })
		);
	}

	deleteSection() {
		const section = this.section();
		if (!section?.sectionId) {
			this.formError.set('The section ID is unavailable. Reload the page and try again.');
			return;
		}
		if (section.requiredStandards.length) {
			this.formError.set('Delete all required standards before deleting this section.');
			return;
		}
		this.mutate(this.api.deleteSection(section.sectionId), () => this.router.navigate([this.base]));
	}

	deleteStandard() {
		const section = this.section();
		const standard = this.standard();
		if (!section?.sectionId || !standard?.standardId) {
			this.formError.set('The section or standard ID is unavailable. Reload the page and try again.');
			return;
		}
		this.mutate(this.api.deleteStandard(section.sectionId, standard.standardId), () =>
			this.router.navigate(this.sectionLink(section.sectionNumber), { queryParams: this.sectionQuery(section) })
		);
	}

	private mutate(request: Observable<unknown>, onSuccess: () => Promise<boolean>) {
		if (this.saving() || this.uncertain()) return;
		this.formError.set('');
		this.saving.set(true);
		this.api.invalidate();
		request
			.pipe(
				takeUntilDestroyed(this.destroyRef),
				finalize(() => this.saving.set(false))
			)
			.subscribe({
				next: () => {
					this.api.invalidate();
					this.uncertain.set(true);
					void onSuccess()
						.then((navigated) => {
							if (!navigated) this.formError.set('The change was saved, but navigation failed. Reload the page.');
						})
						.catch(() => this.formError.set('The change was saved, but navigation failed. Reload the page.'));
				},
				error: (error: unknown) => {
					this.api.invalidate();
					if (
						error instanceof TimeoutError ||
						(error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500))
					) {
						this.uncertain.set(true);
						this.formError.set('The change could not be confirmed. Reload the page to check before trying again.');
					} else if (error instanceof HttpErrorResponse && error.status === 409) {
						this.formError.set('The change conflicts with the current data. Reload the page and try again.');
					} else if (error instanceof HttpErrorResponse && error.status === 400) {
						const data: unknown = error.error;
						let message = '';
						if (data && typeof data === 'object') {
							if ('errors' in data && Array.isArray(data.errors)) {
								message = data.errors.filter((entry: unknown): entry is string => typeof entry === 'string').join(' ');
							}
							if (!message && 'error' in data && typeof data.error === 'string') message = data.error;
						}
						this.formError.set(message || 'The change could not be saved. Check the form and try again.');
					} else {
						this.formError.set('The change could not be saved. Please try again.');
					}
				},
			});
	}
}
