import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CompressionHeaders } from '@dvsa/cvs-microservice-common/api/headers';
import { DefectGETRequiredStandards } from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { DefectCategoryReferenceDataSchema } from '@dvsa/cvs-type-definitions/types/v1/defect-category-reference-data';
import { RecallsSchema } from '@dvsa/cvs-type-definitions/types/v1/recalls';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TestStationSchema } from '@dvsa/cvs-type-definitions/types/v1/test-station';
import { TechRecordSearchSchema } from '@dvsa/cvs-type-definitions/types/v3/tech-record/get/search';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb';
import { environment } from '@environments/environment';
import { CacheKeys } from '@models/cache-keys.enum';
import { Log } from '@models/logs/logs.model';
import { ReferenceDataResourceType } from '@models/reference-data.model';
import {
	DeleteItem,
	ReferenceDataApiResponse,
	ReferenceDataItem,
	ReferenceDataItemApiResponse,
	ResourceKey,
} from '@models/reference-data/reference-data.model';
import { SEARCH_TYPES } from '@models/search-types-enum';
import { TestTypeInfo } from '@models/test-types/testTypeInfo';
import { TestTypesTaxonomy } from '@models/test-types/testTypesTaxonomy';
import { StatusCodes, V3TechRecordModel } from '@models/vehicle-tech-record.model';
import { CacheBucket, withCache } from '@ngneat/cashew';
import { FeatureConfig } from '@store/feature-flags/feature-flags.feature';
import { cloneDeep } from 'lodash-es';
import { EMPTY, defer, expand, last, lastValueFrom, map, switchMap, takeWhile, timeout, timer } from 'rxjs';
import {
	HANDLE_DEFECT_TAXONOMY_ERRORS,
	HANDLE_MEDIA_DOWNLOAD_ERRORS,
} from '../../interceptors/error-handling/error-handling.interceptor';

@Injectable({ providedIn: 'root' })
export class HttpService {
	private readonly http = inject(HttpClient);
	private static readonly TIMEOUT = 30000;
	// These following can be attached to any inbound (GET) / outbound (POST/PUT) requests
	// The API response interceptor handles logic to encode requests & decode responses
	private static readonly GetGzippedPayloadHeaders = new HttpHeaders({
		[CompressionHeaders.inbound.request]: CompressionHeaders.compressionValue,
	});
	private static readonly PostPutGzippedPayloadHeaders = new HttpHeaders({
		[CompressionHeaders.outbound.request]: CompressionHeaders.compressionValue,
	});
	private static readonly InboundOutboundPayloadHeaders = new HttpHeaders({
		[CompressionHeaders.inbound.request]: CompressionHeaders.compressionValue,
		[CompressionHeaders.outbound.request]: CompressionHeaders.compressionValue,
	});
	private readonly refDataBuckets = new Map<string, CacheBucket>();

	getRefDataBucket(resourceType: string): CacheBucket {
		if (!this.refDataBuckets.has(resourceType)) {
			this.refDataBuckets.set(resourceType, new CacheBucket());
		}
		return this.refDataBuckets.get(resourceType)!;
	}

	amendTechRecordVin(newVin: string, systemNumber: string, createdTimestamp: string) {
		return this.http
			.patch<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/updateVin/${systemNumber}/${createdTimestamp}`,
				{ newVin },
				{
					headers: HttpService.GetGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	amendTechRecordVrm(
		newVrm: string,
		isCherishedTransfer: boolean,
		systemNumber: string,
		createdTimestamp: string,
		thirdMark?: string
	) {
		return this.http
			.patch<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/updateVrm/${systemNumber}/${createdTimestamp}`,
				{
					newVrm,
					isCherishedTransfer,
					thirdMark: thirdMark ?? undefined,
				},
				{
					headers: HttpService.GetGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	archiveTechRecord(systemNumber: string, createdTimestamp: string, reasonForArchiving: string) {
		return this.http
			.patch<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/archive/${systemNumber}/${createdTimestamp}`,
				{
					reasonForArchiving,
				},
				{
					headers: HttpService.GetGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	createTechRecord(newVehicleRecord: V3TechRecordModel) {
		const body = cloneDeep<TechRecordType<'put'>>(newVehicleRecord as TechRecordType<'put'>);
		return this.http
			.post<TechRecordType<'get'>>(`${environment.VTM_API_URI}/tech-records/v4`, body, {
				headers: HttpService.InboundOutboundPayloadHeaders,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	fetchDefects(handleErrors = false) {
		return this.http.get<DefectCategoryReferenceDataSchema[]>(`${environment.VTM_API_URI}/defects`, {
			headers: HttpService.GetGzippedPayloadHeaders,
			context: withCache({ key: CacheKeys.DEFECTS }).set(HANDLE_DEFECT_TAXONOMY_ERRORS, handleErrors),
		});
	}

	fetchDefect(id: number) {
		return this.http.get<DefectCategoryReferenceDataSchema>(`${environment.VTM_API_URI}/defects/${id}`);
	}

	deleteDefect(id: string) {
		return this.http
			.delete<void>(`${environment.VTM_API_URI}/defects/categories/${encodeURIComponent(id)}`)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	fetchRequiredStandards(euVehicleCategory: string) {
		return this.http.get<DefectGETRequiredStandards>(
			`${environment.VTM_API_URI}/defects/required-standards?euVehicleCategory=${euVehicleCategory}`,
			{
				headers: HttpService.GetGzippedPayloadHeaders,
				context: withCache({ key: CacheKeys.REQUIRED_STANDARDS + euVehicleCategory }),
			}
		);
	}

	fetchTestStations() {
		return this.http.get<Array<TestStationSchema>>(`${environment.VTM_API_URI}/test-stations`, {
			context: withCache({ key: CacheKeys.TEST_STATIONS }),
			headers: HttpService.GetGzippedPayloadHeaders,
		});
	}

	fetchTestStation(id: string) {
		return this.http.get<TestStationSchema>(`${environment.VTM_API_URI}/test-stations/${id}`);
	}

	generateADRCertificate(systemNumber: string, createdTimestamp: string, certificateType: string) {
		return this.http
			.post<{ message: string; id: string }>(
				`${environment.VTM_API_URI}/tech-records/v4/adrCertificate/${systemNumber}/${createdTimestamp}`,
				{ certificateType }
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	getDocument(paramMap: Map<string, string>) {
		let headers = new HttpHeaders();
		headers = headers.set('Content-Type', 'application/pdf; charset=utf-8');
		headers = headers.set('X-Api-Key', environment.DOCUMENT_RETRIEVAL_API_KEY);

		let params = new HttpParams();
		paramMap.forEach((value, key) => (params = params.set(key, value)));

		return this.http.get(`${environment.VTM_API_URI}/v1/document-retrieval`, {
			headers,
			observe: 'events',
			params,
			responseType: 'text',
		});
	}

	getTestResultMedia(testResultId: string, paramMap: Map<string, string>) {
		let headers = new HttpHeaders();
		headers = headers.set('Content-Type', 'application/zip');
		headers = headers.set('X-Api-Key', environment.DOCUMENT_RETRIEVAL_API_KEY);

		let params = new HttpParams();
		paramMap.forEach((value, key) => (params = params.set(key, value)));

		return this.http.get(`${environment.VTM_API_URI}/v1/document-retrieval/${testResultId}`, {
			context: new HttpContext().set(HANDLE_MEDIA_DOWNLOAD_ERRORS, true),
			headers,
			observe: 'events',
			params,
			responseType: 'text',
		});
	}

	generateLetter(
		vehicleRecord: TechRecordType<'get'>,
		letterType: string,
		paragraphId: number,
		user: { name?: string; email?: string }
	) {
		return this.http
			.post(
				`${environment.VTM_API_URI}/tech-records/v4/letter/${vehicleRecord.systemNumber}/${vehicleRecord.createdTimestamp}`,
				{
					vtmUsername: user.name,
					letterType,
					paragraphId,
					recipientEmailAddress: vehicleRecord.techRecord_applicantDetails_emailAddress
						? vehicleRecord.techRecord_applicantDetails_emailAddress
						: user.email,
				},
				{ responseType: 'text' }
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	generatePlate(vehicleRecord: TechRecordType<'get'>, reason: string, user: { name?: string; email?: string }) {
		return this.http
			.post<Object>(
				`${environment.VTM_API_URI}/tech-records/v4/plate/${vehicleRecord.systemNumber}/${vehicleRecord.createdTimestamp}`,
				{
					reasonForCreation: reason,
					vtmUsername: user.name,
					recipientEmailAddress: vehicleRecord?.techRecord_applicantDetails_emailAddress ?? user.email,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	getRecalls(vin: string) {
		const timeoutMs = environment.production ? 30000 : 10000;
		return this.http
			.get<RecallsSchema>(`${environment.VTM_API_URI}/tech-records/v4/recalls/${vin}`)
			.pipe(timeout(timeoutMs));
	}

	getTechRecordBySysNumberAndTimestamp(systemNumber: string, createdTimestamp: string) {
		return this.http
			.get<TechRecordType<'get'>>(`${environment.VTM_API_URI}/tech-records/v4/${systemNumber}/${createdTimestamp}`, {
				headers: HttpService.GetGzippedPayloadHeaders,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	getTestTypes(typeOfTest?: string) {
		let params = new HttpParams();

		if (typeOfTest !== undefined && typeOfTest !== null) {
			params = params.set('typeOfTest', typeOfTest);
		}

		return this.http.request<TestTypesTaxonomy>('get', `${environment.VTM_API_URI}/test-types`, {
			params,
			context: withCache({ key: CacheKeys.TEST_TYPES }),
			headers: HttpService.GetGzippedPayloadHeaders,
		});
	}

	getTestTypesid(
		id: string,
		fields: Array<string>,
		vehicleType: string,
		vehicleSize?: string,
		vehicleConfiguration?: string,
		vehicleAxles?: number,
		euVehicleCategory?: string,
		vehicleClass?: string,
		vehicleSubclass?: string,
		vehicleWheels?: number
	) {
		if (id === null || id === undefined) {
			throw new Error('Required parameter id was null or undefined when calling getTestTypesid.');
		}

		if (fields === null || fields === undefined) {
			throw new Error('Required parameter fields was null or undefined when calling getTestTypesid.');
		}

		if (vehicleType === null || vehicleType === undefined) {
			throw new Error('Required parameter vehicleType was null or undefined when calling getTestTypesid.');
		}

		let params = new HttpParams();

		// these are checked above so safe to set without check
		params = params.set('fields', fields.join(','));
		params = params.set('vehicleType', vehicleType);

		if (vehicleSize !== undefined && vehicleSize !== null) {
			params = params.set('vehicleSize', vehicleSize);
		}

		if (vehicleConfiguration !== undefined && vehicleConfiguration !== null) {
			params = params.set('vehicleConfiguration', vehicleConfiguration);
		}

		if (vehicleAxles !== undefined && vehicleAxles !== null) {
			params = params.set('vehicleAxles', vehicleAxles);
		}

		if (euVehicleCategory !== undefined && euVehicleCategory !== null) {
			params = params.set('euVehicleCategory', euVehicleCategory);
		}

		if (vehicleClass !== undefined && vehicleClass !== null) {
			params = params.set('vehicleClass', vehicleClass);
		}

		if (vehicleSubclass !== undefined && vehicleSubclass !== null) {
			params = params.set('vehicleSubclass', vehicleSubclass);
		}

		if (vehicleWheels !== undefined && vehicleWheels !== null) {
			params = params.set('vehicleWheels', vehicleWheels);
		}

		return this.http
			.get<TestTypeInfo>(`${environment.VTM_API_URI}/test-types/${encodeURIComponent(String(id))}`, {
				params,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	promoteTechRecord(systemNumber: string, createdTimestamp: string, reasonForPromoting: string) {
		return this.http
			.patch<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/promote/${systemNumber}/${createdTimestamp}`,
				{
					reasonForPromoting,
				},
				{
					headers: HttpService.GetGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	referenceResourceTypeGet(resourceType: string, paginationToken?: string) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error('Required parameter resourceType was null or undefined when calling referenceResourceTypeGet.');
		}

		let params = new HttpParams();

		if (paginationToken !== undefined && paginationToken !== null) {
			params = params.set('paginationToken', paginationToken);
		}

		return this.http.get<ReferenceDataApiResponse>(
			`${environment.VTM_API_URI}/reference/${encodeURIComponent(String(resourceType))}`,
			{
				params,
				context: withCache({
					key: CacheKeys.REFERENCE_DATA + resourceType + (paginationToken ?? ''),
					bucket: this.getRefDataBucket(resourceType),
				}),
			}
		);
	}

	referenceResourceTypeResourceKeyGet(resourceType: string, resourceKey: ResourceKey) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error(
				'Required parameter resourceType was null or undefined when calling referenceResourceTypeResourceKeyGet.'
			);
		}

		if (resourceKey === null || resourceKey === undefined) {
			throw new Error(
				'Required parameter resourceKey was null or undefined when calling referenceResourceTypeResourceKeyGet.'
			);
		}

		const url = `${environment.VTM_API_URI}/reference/${encodeURIComponent(
			String(resourceType)
		)}/${encodeURIComponent(String(resourceKey))}`;

		// Admin types are screen configuration rather than user data, and every reference-data screen
		// fetches one on init. Cache only those; every other single-item lookup must stay fresh.
		// The bucket is keyed on resourceType, so the existing create/amend/delete effects invalidate
		// this entry only when an admin type itself is mutated.
		if (resourceType !== ReferenceDataResourceType.ReferenceDataAdminType) {
			return this.http.get<ReferenceDataItemApiResponse>(url);
		}

		return this.http.get<ReferenceDataItemApiResponse>(url, {
			context: withCache({
				key: CacheKeys.REFERENCE_DATA + resourceType + resourceKey,
				bucket: this.getRefDataBucket(resourceType),
			}),
		});
	}

	referenceResourceTypeResourceKeyDelete(
		resourceType: string,
		resourceKey: ResourceKey,
		body?: Record<string, unknown>
	) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error(
				'Required parameter resourceType was null or undefined when calling referenceResourceTypeResourceKeyDelete.'
			);
		}

		if (resourceKey === null || resourceKey === undefined) {
			throw new Error(
				'Required parameter resourceKey was null or undefined when calling referenceResourceTypeResourceKeyDelete.'
			);
		}

		return this.http.delete<DeleteItem>(
			`${environment.VTM_API_URI}/reference/${encodeURIComponent(
				String(resourceType)
			)}/${encodeURIComponent(String(resourceKey))}`,
			{ body }
		);
	}

	referenceLookupResourceTypeResourceKeyGet(resourceType: string, resourceKey: ResourceKey) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error(
				'Required parameter resourceType was null or undefined when calling referenceLookupResourceTypeResourceKeyGet.'
			);
		}

		if (resourceKey === null || resourceKey === undefined) {
			throw new Error(
				'Required parameter resourceKey was null or undefined when calling referenceLookupResourceTypeResourceKeyGet.'
			);
		}

		return this.http.get<ReferenceDataApiResponse>(
			`${environment.VTM_API_URI}/reference/lookup/${encodeURIComponent(
				String(resourceType)
			)}/${encodeURIComponent(String(resourceKey))}`
		);
	}

	referenceLookupTyresSearchKeyParamGet(searchKey: string, param: string) {
		if (searchKey === null || searchKey === undefined) {
			throw new Error(
				'Required parameter searchKey was null or undefined when calling referenceLookupTyresSearchKeyParamGet.'
			);
		}

		if (param === null || param === undefined) {
			throw new Error(
				'Required parameter param was null or undefined when calling referenceLookupTyresSearchKeyParamGet.'
			);
		}

		return this.http.get<ReferenceDataApiResponse>(
			`${environment.VTM_API_URI}/reference/lookup/tyres/${encodeURIComponent(
				String(searchKey)
			)}/${encodeURIComponent(String(param))}`
		);
	}

	referenceResourceTypeResourceKeyPost(resourceType: string, resourceKey: ResourceKey, body?: unknown) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error(
				'Required parameter resourceType was null or undefined when calling referenceResourceTypeResourceKeyPost.'
			);
		}

		if (resourceKey === null || resourceKey === undefined) {
			throw new Error(
				'Required parameter resourceKey was null or undefined when calling referenceResourceTypeResourceKeyPost.'
			);
		}

		return this.http.post<ReferenceDataItem>(
			`${environment.VTM_API_URI}/reference/${encodeURIComponent(
				String(resourceType)
			)}/${encodeURIComponent(String(resourceKey))}`,
			body
		);
	}

	referenceResourceTypeResourceKeyPut(resourceType: string, resourceKey: ResourceKey, body?: unknown) {
		if (resourceType === null || resourceType === undefined) {
			throw new Error(
				'Required parameter resourceType was null or undefined when calling referenceResourceTypeResourceKeyPut.'
			);
		}

		if (resourceKey === null || resourceKey === undefined) {
			throw new Error(
				'Required parameter resourceKey was null or undefined when calling referenceResourceTypeResourceKeyPut.'
			);
		}

		return this.http.put<ReferenceDataItem>(
			`${environment.VTM_API_URI}/reference/${encodeURIComponent(
				String(resourceType)
			)}/${encodeURIComponent(String(resourceKey))}`,
			body
		);
	}

	searchTechRecords(type: SEARCH_TYPES, term: string) {
		let params = new HttpParams();
		params = params.set('searchCriteria', type);
		params = params.set('additionalInfo', true);

		return this.http
			.get<TechRecordSearchSchema[]>(`${environment.VTM_API_URI}/tech-records/v4/search/${term}`, {
				params,
				headers: HttpService.GetGzippedPayloadHeaders,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	searchTechRecordBySystemNumber(systemNumber: string) {
		return this.searchTechRecords(SEARCH_TYPES.SYSTEM_NUMBER, systemNumber);
	}

	waitForTechRecord(systemNumber: string, options: { expectedStatus?: StatusCodes; initialDelayMs?: number } = {}) {
		const initialDelayMs = options.initialDelayMs ?? 3000;
		const search = () => defer(() => this.searchTechRecordBySystemNumber(systemNumber));
		const initialSearch = initialDelayMs > 0 ? timer(initialDelayMs).pipe(switchMap(search)) : search();
		const findExpectedRecord = (results: TechRecordSearchSchema[]) =>
			options.expectedStatus
				? results.find((record) => record.techRecord_statusCode === options.expectedStatus)
				: results.find((record) => record.techRecord_statusCode !== StatusCodes.ARCHIVED);

		return initialSearch.pipe(
			expand((results, attempt) => {
				if (findExpectedRecord(results)) {
					return EMPTY; // stop retrying
				}

				const delayMs = Math.min(500 * 2 ** attempt, 5000); // exponential backoff (max 5s)

				return timer(delayMs).pipe(switchMap(search));
			}),
			map((results) => {
				if (options.expectedStatus) {
					return findExpectedRecord(results);
				}

				return (
					results.find((r) => r.techRecord_statusCode === 'current') ??
					results.find((r) => r.techRecord_statusCode === 'provisional') ??
					results.find(
						(r) =>
							new Date(r.createdTimestamp).getTime() ===
							Math.max(...results.map((rec) => new Date(rec.createdTimestamp).getTime()))
					) ??
					results[0]
				);
			}),
			takeWhile((record) => !record, true), // include final successful emission
			last()
		);
	}

	testResultsSystemNumberGet(
		systemNumber: string,
		status?: string,
		fromDateTime?: Date,
		toDateTime?: Date,
		testResultId?: string,
		version?: string
	) {
		if (systemNumber === null || systemNumber === undefined) {
			throw new Error('Required parameter systemNumber was null or undefined when calling testResultsSystemNumberGet.');
		}

		let params = new HttpParams();

		if (status !== undefined && status !== null) {
			params = params.set('status', status);
		}

		if (fromDateTime !== undefined && fromDateTime !== null) {
			params = params.set('fromDateTime', fromDateTime.toISOString());
		}

		if (toDateTime !== undefined && toDateTime !== null) {
			params = params.set('toDateTime', toDateTime.toISOString());
		}

		if (testResultId !== undefined && testResultId !== null) {
			params = params.set('testResultId', testResultId);
		}

		if (version !== undefined && version !== null) {
			params = params.set('version', version);
		}

		return this.http
			.get<TestResultSchema[]>(`${environment.VTM_API_URI}/test-results/${encodeURIComponent(String(systemNumber))}`, {
				params,
				headers: HttpService.GetGzippedPayloadHeaders,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	testResultsPost(body: TestResultSchema) {
		if (body === null || body === undefined) {
			throw new Error('Required parameter body was null or undefined when calling testResultsPost.');
		}

		return this.http
			.post<{ testResultId: string }>(`${environment.VTM_API_URI}/test-results`, body, {
				headers: HttpService.PostPutGzippedPayloadHeaders,
			})
			.pipe(timeout(HttpService.TIMEOUT));
	}

	testResultsSystemNumberPut(body: TestResultSchema, systemNumber: string) {
		if (body === null || body === undefined) {
			throw new Error('Required parameter body was null or undefined when calling testResultsSystemNumberPut.');
		}

		if (systemNumber === null || systemNumber === undefined) {
			throw new Error('Required parameter systemNumber was null or undefined when calling testResultsSystemNumberPut.');
		}

		return this.http
			.put<TestResultSchema>(
				`${environment.VTM_API_URI}/test-results/${encodeURIComponent(String(systemNumber))}`,
				body,
				{
					headers: HttpService.PostPutGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	unarchiveTechRecord(systemNumber: string, createdTimestamp: string, reasonForUnarchiving: string, status: string) {
		return this.http
			.post<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/unarchive/${systemNumber}/${createdTimestamp}`,
				{
					reasonForUnarchiving,
					status,
				},
				{
					headers: HttpService.PostPutGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	updateTechRecord(systemNumber: string, createdTimestamp: string, techRecord: TechRecordType<'put'>) {
		return this.http
			.patch<TechRecordType<'get'>>(
				`${environment.VTM_API_URI}/tech-records/v4/${systemNumber}/${createdTimestamp}`,
				techRecord,
				{
					headers: HttpService.PostPutGzippedPayloadHeaders,
				}
			)
			.pipe(timeout(HttpService.TIMEOUT));
	}

	sendLogs = async (logs: Log[]) => {
		const headers = new HttpHeaders().set('x-api-key', environment.LOGS_API_KEY);

		return lastValueFrom(
			this.http
				.post(`${environment.VTM_API_URI}/log`, logs, {
					headers,
					observe: 'response',
				})
				.pipe(timeout(HttpService.TIMEOUT))
		);
	};

	getFeatureFlags() {
		return this.http.get<FeatureConfig>(`${environment.VTM_API_URI}/feature-flags/VTM`);
	}
}
