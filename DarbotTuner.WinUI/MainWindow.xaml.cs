using Microsoft.UI;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.Web.WebView2.Core;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Windows.Graphics;
using Windows.UI;

namespace DarbotTuner.WinUI;

public sealed partial class MainWindow : Window
{
    private static readonly Uri DashboardUri = new("http://127.0.0.1:8766/");
    private static readonly Uri HealthUri = new("http://127.0.0.1:8766/health");
    private readonly HttpClient httpClient = new(
        new SocketsHttpHandler { UseProxy = false })
    {
        Timeout = TimeSpan.FromSeconds(5),
    };
    private readonly CancellationTokenSource lifetime = new();
    private readonly SemaphoreSlim dashboardGate = new(1, 1);
    private readonly WebView2 DashboardWebView = new();
    private Process? ownedBackendProcess;
    private string? lastBackendError;
    private bool dashboardAttached;

    public MainWindow()
    {
        InitializeComponent();
        DashboardWebView.NavigationCompleted += DashboardWebView_NavigationCompleted;
        DashboardHost.Children.Add(DashboardWebView);
        AppWindow.Resize(new SizeInt32(1440, 900));
        Closed += MainWindow_Closed;
        ObserveBackgroundTask(InitializeAsync(), "Service initialization");
        ObserveBackgroundTask(MonitorServiceAsync(lifetime.Token), "Service monitor");
    }

    private async void ObserveBackgroundTask(Task task, string operation)
    {
        try
        {
            await task;
        }
        catch (OperationCanceledException) when (lifetime.IsCancellationRequested)
        {
            // Normal window shutdown.
        }
        catch (Exception ex)
        {
            SetServiceStatus($"{operation} failed: {ex.Message}", Colors.IndianRed, false);
            EmptyState.Visibility = Visibility.Visible;
        }
    }

    private async Task InitializeAsync()
    {
        try
        {
            SetServiceStatus("Checking local service…", Colors.Goldenrod, true);
            for (var attempt = 0; attempt < 3; attempt++)
            {
                if (await IsServiceHealthyAsync(lifetime.Token))
                {
                    SetServiceStatus("Attached to existing local service", Colors.LimeGreen, false);
                    await ShowDashboardAsync();
                    return;
                }

                await Task.Delay(500, lifetime.Token);
            }

            SetServiceStatus("Waiting for local service", Colors.Goldenrod, false);
        }
        catch (OperationCanceledException) when (lifetime.IsCancellationRequested)
        {
            // Normal window shutdown.
        }
    }

    private async void StartServiceButton_Click(object sender, RoutedEventArgs e)
    {
        StartServiceButton.IsEnabled = false;
        try
        {
            await EnsureServiceAsync(lifetime.Token);
        }
        catch (OperationCanceledException)
        {
            SetServiceStatus("Service startup cancelled", Colors.IndianRed, false);
        }
        catch (Exception ex)
        {
            StopOwnedBackend();
            SetServiceStatus($"Service failed: {ex.Message}", Colors.IndianRed, false);
        }
        finally
        {
            StartServiceButton.IsEnabled = true;
        }
    }

    private async Task EnsureServiceAsync(CancellationToken cancellationToken)
    {
        SetServiceStatus("Checking local service…", Colors.Goldenrod, true);
        if (await IsServiceHealthyAsync(cancellationToken))
        {
            SetServiceStatus("Attached to existing local service", Colors.LimeGreen, false);
            await ShowDashboardAsync();
            return;
        }

        StartOwnedBackend();
        SetServiceStatus("Starting Darbot Tuner service…", Colors.Goldenrod, true);

        for (var attempt = 0; attempt < 40; attempt++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (ownedBackendProcess?.HasExited == true)
            {
                var detail = string.IsNullOrWhiteSpace(lastBackendError)
                    ? $"exit code {ownedBackendProcess.ExitCode}"
                    : lastBackendError;
                throw new InvalidOperationException($"Native OBD Bot exited: {detail}");
            }

            if (await IsServiceHealthyAsync(cancellationToken))
            {
                SetServiceStatus("Local service ready", Colors.LimeGreen, false);
                await ShowDashboardAsync();
                return;
            }

            await Task.Delay(500, cancellationToken);
        }

        var timeoutDetail = string.IsNullOrWhiteSpace(lastBackendError)
            ? "no error output was returned"
            : lastBackendError;
        StopOwnedBackend();
        throw new TimeoutException($"The service did not pass /health within 20 seconds: {timeoutDetail}");
    }

    private void StartOwnedBackend()
    {
        if (ownedBackendProcess is { HasExited: false }) return;

        var executable = GetConfiguredValue("DARBOT_NATIVE_EXECUTABLE")
            ?? Path.Combine(AppContext.BaseDirectory, "native", "obd-bot.exe");
        if (!File.Exists(executable))
        {
            var repositoryRoot = FindRepositoryRoot();
            if (repositoryRoot is not null) executable = Path.Combine(repositoryRoot, "target", "release", "obd-bot.exe");
        }
        if (!File.Exists(executable)) throw new FileNotFoundException("Native OBD Bot executable is missing; rebuild the complete native package.", executable);
        executable = Path.GetFullPath(executable);
        var startInfo = new ProcessStartInfo
        {
            FileName = executable,
            WorkingDirectory = Path.GetDirectoryName(executable)!,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        startInfo.ArgumentList.Add("--headless");
        startInfo.ArgumentList.Add("--port");
        startInfo.ArgumentList.Add("8766");

        lastBackendError = null;
        ownedBackendProcess = new Process { StartInfo = startInfo, EnableRaisingEvents = true };
        ownedBackendProcess.ErrorDataReceived += (_, args) =>
        {
            if (!string.IsNullOrWhiteSpace(args.Data)) lastBackendError = args.Data;
        };
        ownedBackendProcess.Exited += (_, _) => DispatcherQueue.TryEnqueue(async () =>
        {
            if (!await IsServiceHealthyAsync(CancellationToken.None))
            {
                SetServiceStatus("Local service stopped", Colors.IndianRed, false);
                EmptyState.Visibility = Visibility.Visible;
            }
        });

        if (!ownedBackendProcess.Start())
        {
            throw new InvalidOperationException("Native OBD Bot process could not be started");
        }
        ownedBackendProcess.BeginOutputReadLine();
        ownedBackendProcess.BeginErrorReadLine();
    }

    private async Task<bool> IsServiceHealthyAsync(CancellationToken cancellationToken)
    {
        try
        {
            using var response = await httpClient.GetAsync(HealthUri, cancellationToken);
            if (!response.IsSuccessStatusCode) return false;

            await using var body = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(body, cancellationToken: cancellationToken);
            var root = document.RootElement;
            return root.ValueKind == JsonValueKind.Object
                && root.TryGetProperty("status", out var status)
                && status.ValueKind == JsonValueKind.String
                && status.GetString() == "healthy"
                && root.TryGetProperty("service", out var service)
                && service.ValueKind == JsonValueKind.String
                && service.GetString() == "Darbot Tuner"
                && root.TryGetProperty("runtime", out var runtime)
                && runtime.GetString() == "rust";
        }
        catch (HttpRequestException)
        {
            return false;
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return false;
        }
        catch (ObjectDisposedException)
        {
            return false;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private async Task MonitorServiceAsync(CancellationToken cancellationToken)
    {
        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                await Task.Delay(TimeSpan.FromSeconds(3), cancellationToken);
                var healthy = await IsServiceHealthyAsync(cancellationToken);
                if (healthy)
                {
                    if (!dashboardAttached || EmptyState.Visibility == Visibility.Visible)
                    {
                        SetServiceStatus("Local service ready", Colors.LimeGreen, false);
                        await ShowDashboardAsync();
                    }
                }
                else if (dashboardAttached)
                {
                    dashboardAttached = false;
                    EmptyState.Visibility = Visibility.Visible;
                    SetServiceStatus("Local service stopped", Colors.IndianRed, false);
                }
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Normal window shutdown.
        }
    }

    private async Task ShowDashboardAsync()
    {
        await dashboardGate.WaitAsync(lifetime.Token);
        try
        {
            await DashboardWebView.EnsureCoreWebView2Async();
            DashboardWebView.Source = DashboardUri;
            dashboardAttached = true;
            EmptyState.Visibility = Visibility.Collapsed;
        }
        finally
        {
            dashboardGate.Release();
        }
    }

    private async void RefreshButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            if (!await IsServiceHealthyAsync(lifetime.Token))
            {
                EmptyState.Visibility = Visibility.Visible;
                SetServiceStatus("Local service is not reachable", Colors.IndianRed, false);
                return;
            }

            if (DashboardWebView.CoreWebView2 is null)
            {
                await ShowDashboardAsync();
            }
            else
            {
                DashboardWebView.Reload();
            }
        }
        catch (OperationCanceledException) when (lifetime.IsCancellationRequested)
        {
            // Normal window shutdown.
        }
        catch (Exception ex)
        {
            SetServiceStatus($"Dashboard refresh failed: {ex.Message}", Colors.IndianRed, false);
        }
    }

    private void DashboardWebView_NavigationCompleted(
        WebView2 sender,
        CoreWebView2NavigationCompletedEventArgs args)
    {
        if (!args.IsSuccess)
        {
            dashboardAttached = false;
            EmptyState.Visibility = Visibility.Visible;
            SetServiceStatus($"Dashboard navigation failed: {args.WebErrorStatus}", Colors.IndianRed, false);
        }
        else
        {
            dashboardAttached = true;
            EmptyState.Visibility = Visibility.Collapsed;
            SetServiceStatus("Local service ready", Colors.LimeGreen, false);
        }
    }

    private void SetServiceStatus(string message, Color color, bool busy)
    {
        StatusText.Text = message;
        StatusDot.Fill = new SolidColorBrush(color);
        ServiceProgress.IsActive = busy;
        ServiceProgress.Visibility = busy ? Visibility.Visible : Visibility.Collapsed;
    }

    private static string? FindRepositoryRoot()
    {
        var configuredRoot = GetConfiguredValue("DARBOT_REPOSITORY_ROOT");
        if (!string.IsNullOrWhiteSpace(configuredRoot))
        {
            var fullConfiguredRoot = Path.GetFullPath(configuredRoot);
            if (File.Exists(Path.Combine(fullConfiguredRoot, "apps", "obd-bot", "src-tauri", "Cargo.toml")))
            {
                return fullConfiguredRoot;
            }
        }

        foreach (var start in new[] { Environment.CurrentDirectory, AppContext.BaseDirectory })
        {
            var directory = new DirectoryInfo(start);
            for (var depth = 0; directory is not null && depth < 10; depth++, directory = directory.Parent)
            {
                if (File.Exists(Path.Combine(directory.FullName, "apps", "obd-bot", "src-tauri", "Cargo.toml")))
                {
                    return directory.FullName;
                }
            }
        }
        return null;
    }

    private static string? GetConfiguredValue(string name)
    {
        var processValue = Environment.GetEnvironmentVariable(name);
        if (!string.IsNullOrWhiteSpace(processValue)) return processValue;

        var userValue = Environment.GetEnvironmentVariable(name, EnvironmentVariableTarget.User);
        return string.IsNullOrWhiteSpace(userValue) ? null : userValue;
    }

    private void StopOwnedBackend()
    {
        try
        {
            if (ownedBackendProcess is { HasExited: false })
            {
                ownedBackendProcess.Kill(entireProcessTree: true);
                ownedBackendProcess.WaitForExit(3000);
            }
        }
        catch (InvalidOperationException)
        {
            // The process exited between the state check and cleanup.
        }
        finally
        {
            ownedBackendProcess?.Dispose();
            ownedBackendProcess = null;
        }
    }

    private void MainWindow_Closed(object sender, WindowEventArgs args)
    {
        lifetime.Cancel();
        httpClient.Dispose();
        StopOwnedBackend();
        // In-flight UI tasks still use the gate and cancellation source while unwinding.
    }
}
