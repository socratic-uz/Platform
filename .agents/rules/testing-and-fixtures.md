# Socratic Testing & Fixtures Guidelines

This document establishes standards for unit and integration testing in Socratic backend and frontend test suites.

---

## 1. Test Project Structure
Each microservice has an associated test project:
- `src/Backend/Identifying/Identifying.Test/`
- `src/Backend/Shopping/Shopping.Test/`
- `src/Backend/Ordering/Ordering.Test/`
- `src/Backend/Paying/Paying.Test/`
- `src/Backend/Contacting/Contacting.Test/`

### Решения в формате .slnx:
Socratic использует современный формат решений **`.slnx`** (XML-based solution):
- Полное решение: `Socratic.slnx`
- Подсистемы: `Shared.slnx`, `UI.slnx`, `Shopping.slnx`, `Ordering.slnx`, `Paying.slnx`, `Identifying.slnx`
- Команда запуска всех тестов: `dotnet test Socratic.slnx --filter "Category!=Integration"`

---

## 2. Unit Testing: Mocking ScyllaDB ISession
For pure domain and business logic testing, do NOT attempt live connections to ScyllaDB. Mock the driver session:

```csharp
using Moq;
using Cassandra;

public class ScyllaOrderRepositoryTests
{
    private readonly Mock<ISession> _sessionMock;
    private readonly Mock<PreparedStatement> _prepStmtMock;

    public ScyllaOrderRepositoryTests()
    {
        _sessionMock = new Mock<ISession>();
        _prepStmtMock = new Mock<PreparedStatement>();

        _sessionMock.Setup(s => s.PrepareAsync(It.IsAny<string>()))
            .ReturnsAsync(_prepStmtMock.Object);
    }
}
```

---

## 3. Integration Testing: ScyllaFixture & Testcontainers
- Integration tests requiring live CQL execution use `ScyllaFixture` (e.g. in `Paying.Test/Integration/ScyllaFixture.cs`).
- Integration tests must handle connection retries gracefully if containers are spinning up.
- Never hardcode production IP addresses or production keyspace names in test configurations.

---

## 4. Cross-Platform E2E & External App Automation Standards

Для сквозного E2E-тестирования кроссплатформенного фронтенда (**WebBrowser + Windows + Android**) и сценариев с участием **сторонних приложений** (например, `Voice SIP Agent` на Android, `Linphone` на Windows, внешние платёжные/логистические клиенты) закрепляется следующий стандарт инструментов:

| Платформа / Контекст | Основной стандарт | Альтернатива (единый W3C WebDriver) | Инспектор / Отладка |
| :--- | :--- | :--- | :--- |
| **WebBrowser** (`Blazor Web App`) | **Playwright** (`Microsoft.Playwright`) | `WebdriverIO` / `Selenium` | Playwright Trace Viewer / DevTools |
| **Windows (`WebView2` / `Blazor Hybrid` DOM)** | **Playwright** по CDP (`--remote-debugging-port`) | `WebdriverIO` | DevTools / CDP |
| **Windows (нативный UI и сторонние `.exe`, напр. `Linphone`)** | **FlaUI (`UIA3`)** поверх Microsoft UI Automation | **Appium (`NovaWindows2`)** | **FlaUInspect** / **Appium Inspector** |
| **Android (`MAUI` / `BlazorWebView` и сторонние `.apk`, напр. `Voice SIP Agent`)** | **Appium (`UiAutomator2`)** | — | **Appium Inspector** + **`scrcpy`** (USB-экран) |

### Правила применения:
1. **Единый оркестратор:** бизнес-шаги выносятся в общие Page Objects / Screenplay-сценарии (например, на C# `xUnit`/`NUnit` или `WebdriverIO`), которые могут держать несколько параллельных сессий одновременно (браузер + Windows + Android).
2. **Сторонние SIP-клиенты (`Linphone` / `Voice SIP Agent`):**
   - На Android для переключения между приложением и сторонним SIP-агентом используется **Appium (`UiAutomator2`)** (`activateApp` / `noReset: true`).
   - На Windows для проверки логики звонков без привязки к GUI допускается CLI-клиент (`linphonecsh` / `linphonec`), а при необходимости проверки реального окна — **FlaUI (`UIA3`)** или **Appium (`NovaWindows2`)**.
3. **Изоляция секретов и сессий:** учётные данные тестовых аккаунтов и реальных устройств не коммитятся в репозиторий; при работе со сторонними приложениями на реальных устройствах используется `appium:noReset = true` во избежание сброса авторизации и повторных антибот-проверок.
