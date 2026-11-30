import { cancelBatchGuard } from '@/src/app/guards/cancel-batch/cancel-batch.guard';
import { FeatureToggleGuard } from '@/src/app/guards/feature-toggle-guard/feature-toggle.guard';
import { RoleGuard } from '@/src/app/guards/role-guard/roles.guard';
import { Roles } from '@/src/app/models/roles.enum';
import { BatchRoutes, RootRoutes } from '@/src/app/models/routes.enum';
import { techRecordDataResolver } from '@/src/app/resolvers/tech-record-data/tech-record-data.resolver';
import { AxlesService } from '@/src/app/services/axles/axles.service';
import { FeatureFlags } from '@/src/app/services/feature-toggle-service/feature-toggle-service';
import { selectBatchMode, selectBatchModeDescriptor } from '@/src/app/store/batch/batch.selectors';
import { inject } from '@angular/core';
import { CanActivateFn, ResolveFn, Router, Routes } from '@angular/router';
import { MsalGuard } from '@azure/msal-angular';
import { Store } from '@ngrx/store';

export const batchModeGuard: CanActivateFn = () =>
	inject(Store).selectSignal(selectBatchMode)()
		? true
		: inject(Router).createUrlTree([RootRoutes.BATCH, BatchRoutes.SELECT_BATCH_MODE]);

export const batchTitleResolver: ResolveFn<string> = (route) => {
	const descriptor = inject(Store).selectSignal(selectBatchModeDescriptor)();
	return (route.data['title'] as string).replace(/batch/i, (word) =>
		word === 'Batch' ? `${descriptor.charAt(0).toUpperCase()}${descriptor.slice(1)}` : descriptor
	);
};

export const routes: Routes = [
	{
		path: '',
		data: { roles: Roles.TechRecordCreate, featureToggleName: FeatureFlags.BATCH_REDESIGN },
		canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard],
		canDeactivate: [cancelBatchGuard],
		resolve: { data: techRecordDataResolver },
		providers: [AxlesService],
		children: [
			{
				path: '',
				pathMatch: 'full',
				redirectTo: BatchRoutes.SELECT_BATCH_MODE,
			},
			{
				path: BatchRoutes.SELECT_BATCH_MODE,
				data: {
					title: 'Create or update a batch of technical records',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: { url: RootRoutes.ROOT },
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard],
				loadComponent: () =>
					import('./select-batch-mode/select-batch-mode.component').then((m) => m.SelectBatchModeComponent),
			},
			{
				path: BatchRoutes.CANCEL_BATCH,
				data: {
					title: 'Cancel batch',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: {},
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard],
				resolve: { title: batchTitleResolver },
				loadComponent: () => import('./cancel-batch/cancel-batch.component').then((m) => m.CancelBatchComponent),
			},
			{
				path: BatchRoutes.ENTER_BATCH_DETAILS,
				data: {
					title: 'Enter details for this batch',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: { url: `${RootRoutes.BATCH}/${BatchRoutes.SELECT_BATCH_MODE}` },
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard, batchModeGuard],
				resolve: { title: batchTitleResolver },
				loadComponent: () =>
					import('./enter-batch-details/enter-batch-details.component').then((m) => m.EnterBatchDetailsComponent),
			},
			{
				path: BatchRoutes.ENTER_BATCH_SIZE,
				data: {
					title: 'Enter number of vehicles in this batch',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: { url: `${RootRoutes.BATCH}/${BatchRoutes.ENTER_BATCH_DETAILS}` },
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard, batchModeGuard],
				resolve: { title: batchTitleResolver },
				loadComponent: () =>
					import('./enter-batch-size/enter-batch-size.component').then((m) => m.EnterBatchSizeComponent),
			},
			{
				path: BatchRoutes.ENTER_BATCH_IDENTIFIERS,
				data: {
					title: 'Enter details for each vehicle in this batch',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: { url: `${RootRoutes.BATCH}/${BatchRoutes.ENTER_BATCH_SIZE}` },
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard, batchModeGuard],
				resolve: { title: batchTitleResolver },
				loadComponent: () =>
					import('./enter-batch-identifiers/enter-batch-identifiers.component').then((m) => m.EnterBatchIdentifiers),
			},
			{
				path: BatchRoutes.ENTER_TECH_RECORD_DETAILS,
				data: {
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					isEditing: true,
				},
				canActivate: [MsalGuard, RoleGuard, FeatureToggleGuard, batchModeGuard],
				children: [
					{
						path: '',
						data: {
							title: 'Enter technical record details for this batch',
							roles: Roles.TechRecordCreate,
							featureToggleName: FeatureFlags.BATCH_REDESIGN,
							backlink: { url: `${RootRoutes.BATCH}/${BatchRoutes.ENTER_BATCH_IDENTIFIERS}` },
							isEditing: true,
						},
						resolve: { title: batchTitleResolver },
						loadComponent: () =>
							import('./enter-tech-record-details/enter-tech-record-details.component').then(
								(m) => m.EnterTechRecordDetailsComponent
							),
					},
					{
						path: BatchRoutes.TYRE_SEARCH,
						data: {
							title: 'Tyre search for this batch',
							roles: Roles.TechRecordCreate,
							isEditing: true,
							featureToggleName: FeatureFlags.BATCH_REDESIGN,
							backlink: { url: `${RootRoutes.BATCH}/${BatchRoutes.ENTER_TECH_RECORD_DETAILS}` },
						},
						canActivate: [MsalGuard, RoleGuard],
						resolve: { title: batchTitleResolver },
						loadComponent: () =>
							import('../components/tech-record-search-tyres/tech-record-search-tyres.component').then(
								(m) => m.TechRecordSearchTyresComponent
							),
					},
				],
			},
			{
				path: BatchRoutes.BATCH_SUMMARY,
				data: {
					title: 'Batch summary',
					roles: Roles.TechRecordCreate,
					featureToggleName: FeatureFlags.BATCH_REDESIGN,
					backlink: { url: RootRoutes.ROOT, label: 'Go back to home page' },
				},
				canActivate: [MsalGuard, RoleGuard, batchModeGuard],
				resolve: { title: batchTitleResolver },
				loadComponent: () => import('./batch-summary/batch-summary.component').then((m) => m.BatchSummaryComponent),
			},
		],
	},
];
