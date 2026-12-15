import { HTTP_INTERCEPTORS, HttpClient, HttpContext } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ErrorInterceptor, HANDLE_DEFECT_TAXONOMY_ERRORS } from '../error-handling.interceptor';

@Component({
	selector: 'app-dummy-component',
	template: '',
})
class DummyComponent {}

describe('ErrorInterceptor', () => {
	let router: Router;
	let http: HttpClient;
	let httpController: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({
			imports: [DummyComponent, HttpClientTestingModule],
			providers: [
				provideRouter([
					{
						path: '',
						component: DummyComponent,
					},
					{
						path: 'error',
						component: DummyComponent,
					},
				]),
				ErrorInterceptor,
				{
					provide: HTTP_INTERCEPTORS,
					useClass: ErrorInterceptor,
					multi: true,
				},
			],
		});
	});

	beforeEach(() => {
		router = TestBed.inject(Router);
		http = TestBed.inject(HttpClient);
		httpController = TestBed.inject(HttpTestingController);
		vi.clearAllMocks();
	});

	it('should be created', () => {
		const interceptor: ErrorInterceptor = TestBed.inject(ErrorInterceptor);

		expect(interceptor).toBeTruthy();
	});

	it('should navigate to error page on a 500', async () => {
		await router.navigateByUrl('/');

		http.get('http://www.google.com').subscribe({
			next: () => {},
			error: (e) => {
				expect(e.status).toBe(500);
			},
		});

		const req = httpController.expectOne('http://www.google.com');
		req.flush('string', { status: 500, statusText: 'Internal Server Error' });

		await vi.waitFor(() => expect(router.url).toBe('/error'));
	});

	it('should not navigate to error page on a success', fakeAsync(() => {
		http.get('http://www.google.com').subscribe({
			next: (response) => {
				expect(response).toBe('string');
			},
			error: () => {},
		});

		const req = httpController.expectOne('http://www.google.com');
		req.flush('string');
		tick();
		expect(router.url).toBe('/');
	}));

	it('lets defect taxonomy forms handle server errors without redirecting', async () => {
		await router.navigateByUrl('/');
		const navigate = vi.spyOn(router, 'navigateByUrl');
		http
			.post(
				'/defects/categories',
				{},
				{
					context: new HttpContext().set(HANDLE_DEFECT_TAXONOMY_ERRORS, true),
				}
			)
			.subscribe({ error: () => {} });
		httpController.expectOne('/defects/categories').flush({}, { status: 500, statusText: 'Failure' });
		expect(navigate).not.toHaveBeenCalled();
	});
});
