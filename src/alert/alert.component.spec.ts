import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AlertType } from '../interfaces/alert.interface';
import { AlertComponent } from './alert.component';

type MessageInput = string | { value: string; isTranslated: boolean };

@Component({
  selector: 'app-alert-test-host',
  imports: [AlertComponent],
  template: `
    <app-alert
      [severity]="severity()"
      [title]="title()"
      [subTitle]="subTitle()"
      [message]="message()"
      [dismissible]="dismissible()"
      [expandable]="expandable()"
      [retry]="retry()"
      (clickClose)="closeCount = closeCount + 1"
      (clickRetry)="retryCount = retryCount + 1">
      @if (projectedText()) {
        <p class="projected">{{ projectedText() }}</p>
      }
    </app-alert>
  `,
})
class AlertTestHostComponent {
  severity = input<AlertType>(AlertType.Error);
  title = input<string | undefined>('');
  subTitle = input<string | undefined>('');
  message = input<MessageInput | undefined>();
  dismissible = input(true);
  expandable = input(false);
  retry = input(true);
  projectedText = input<string | undefined>();

  closeCount = 0;
  retryCount = 0;
}

describe('AlertComponent', () => {
  let fixture: ComponentFixture<AlertTestHostComponent>;
  let host: AlertTestHostComponent;

  const render = (inputs: Record<string, unknown> = {}) => {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  };

  const closeButton = () => fixture.debugElement.query(By.css('mat-icon.top-right-icon'));
  const retryButton = () => fixture.debugElement.query(By.css('button[mat-flat-button]'));
  const expandControl = () => fixture.debugElement.query(By.css('.display-flex.pointer'));
  const projectedContent = () => fixture.debugElement.query(By.css('p.projected'));
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlertTestHostComponent, TranslateModule.forRoot()],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      common: { tryAgain: 'Try again please' },
      test: {
        title: 'Translated title',
        subtitle: 'Translated subtitle',
        message: 'Translated message',
      },
    });
    translate.use('en');

    fixture = TestBed.createComponent(AlertTestHostComponent);
    host = fixture.componentInstance;
  });

  it('shouldEmitClickClose_whenCloseButtonIsClicked', () => {
    render({ title: 'test.title' });

    closeButton().nativeElement.click();
    fixture.detectChanges();

    expect(host.closeCount).toBe(1);
    expect(host.retryCount).toBe(0);
  });

  it('shouldEmitClickRetryAndShowTranslatedLabel_whenRetryButtonIsClicked', () => {
    render({ title: 'test.title' });

    expect(retryButton().nativeElement.textContent.trim()).toBe('Try again please');

    retryButton().nativeElement.click();
    fixture.detectChanges();

    expect(host.retryCount).toBe(1);
    expect(host.closeCount).toBe(0);
  });

  it('shouldHideRetryButton_whenRetryIsFalse', () => {
    render({ title: 'test.title', retry: false });

    expect(retryButton()).toBeNull();
    expect(closeButton()).not.toBeNull();
  });

  it('shouldHideCloseButton_whenDismissibleIsFalse', () => {
    render({ title: 'test.title', dismissible: false });

    expect(closeButton()).toBeNull();
    expect(retryButton()).not.toBeNull();
  });

  it('shouldTranslateTitleSubtitleAndMessage_whenMessageIsNotYetTranslated', () => {
    render({ title: 'test.title', subTitle: 'test.subtitle', message: 'test.message' });

    expect(text()).toContain('Translated title');
    expect(text()).toContain('Translated subtitle');
    expect(text()).toContain('Translated message');
  });

  it('shouldShowMessageAsIs_whenMessageIsAlreadyTranslated', () => {
    render({ title: 'test.title', message: { value: 'test.message', isTranslated: true } });

    expect(text()).toContain('test.message');
    expect(text()).not.toContain('Translated message');
  });

  it('shouldShowProjectedContent_whenContentIsProvided', () => {
    render({ title: 'test.title', projectedText: 'Projected text' });

    expect(projectedContent().nativeElement.textContent).toBe('Projected text');
  });

  it('shouldNotShowProjectedContent_whenNoContentIsProvided', () => {
    render({ title: 'test.title' });

    expect(projectedContent()).toBeNull();
  });

  it('shouldShowMessage_whenNoTitleAndNoSubtitleAreProvided', () => {
    render({ message: 'test.message' });

    expect(text()).toContain('Translated message');
  });

  it('shouldShowMessageAndRetry_whenNoTitleAndNotDismissible', () => {
    render({ message: 'test.message', dismissible: false });

    expect(text()).toContain('Translated message');
    expect(retryButton()).not.toBeNull();
  });
  it('shouldOpenAndCloseDetails_whenExpandControlIsClicked', () => {
    render({
      title: 'test.title',
      dismissible: false,
      expandable: true,
      message: 'test.message',
      projectedText: 'Projected text',
    });

    expect(text()).toContain('Translated title');
    expect(text()).not.toContain('Translated message');
    expect(projectedContent()).toBeNull();
    expect(retryButton()).toBeNull();

    expandControl().nativeElement.click();
    fixture.detectChanges();

    expect(text()).toContain('Translated message');
    expect(projectedContent()).not.toBeNull();
    expect(retryButton()).not.toBeNull();

    expandControl().nativeElement.click();
    fixture.detectChanges();

    expect(text()).not.toContain('Translated message');
    expect(projectedContent()).toBeNull();
  });
});
