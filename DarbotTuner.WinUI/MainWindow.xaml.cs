using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System;
using System.Diagnostics;
using System.Net.Http;
using System.Threading.Tasks;

namespace DarbotTuner.WinUI;

public sealed partial class MainWindow : Window
{
    private Process? backendProcess;
    private HttpClient httpClient;

    public MainWindow()
    {
        InitializeComponent();
        httpClient = new HttpClient();
    }

    private void LaunchBackendButton_Click(object sender, RoutedEventArgs e)
    {
        if (backendProcess == null || backendProcess.HasExited)
        {
            try
            {
                backendProcess = Process.Start("python", "darbot_tuner.py");
                StatusText.Text = "Backend launched.";
            }
            catch (Exception ex)
            {
                ShowErrorDialog("Backend Launch Failed", ex.Message);
                StatusText.Text = "Launch failed: " + ex.Message;
            }
        }
        else
        {
            StatusText.Text = "Backend already running";
        }
    }

    private async void ConnectButton_Click(object sender, RoutedEventArgs e)
    {
        StatusText.Text = "Connecting to OBD-II...";
        try
        {
            // Attempt to connect to backend service first if not running
            if (backendProcess == null || backendProcess.HasExited)
            {
                LaunchBackendButton_Click(sender, e);
                await Task.Delay(1000); // Give backend time to start
            }

            // Call our API to connect to OBD device
            var response = await httpClient.GetAsync("http://localhost:5000/api/connect");
            if (response.IsSuccessStatusCode)
            {
                StatusText.Text = "Connected to OBD-II device";
            }
            else
            {
                StatusText.Text = "Failed to connect: " + await response.Content.ReadAsStringAsync();
            }
        }
        catch (Exception ex)
        {
            StatusText.Text = "Connection error: " + ex.Message;
        }
    }

    private void LaunchAndrOBDButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start("python", "-m darbot_tuner.tools.androbd");
            StatusText.Text = "AndrOBD launched";
        }
        catch (Exception ex)
        {
            ShowErrorDialog("AndrOBD Launch Failed", ex.Message);
        }
    }

    private void LaunchFreeDiagButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start("python", "-c \"from darbot_tuner.tools import freediag; freediag.run_scan()\"");
            StatusText.Text = "FreeDiag launched";
        }
        catch (Exception ex)
        {
            ShowErrorDialog("FreeDiag Launch Failed", ex.Message);
        }
    }

    private void LaunchCarHackingButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start("python", "-c \"from darbot_tuner.tools import car_info; car_info()\"");
            StatusText.Text = "Car Hacking Tools launched";
        }
        catch (Exception ex)
        {
            ShowErrorDialog("Car Hacking Tools Launch Failed", ex.Message);
        }
    }

    private async void ShowErrorDialog(string title, string message)
    {
        var dialog = new ContentDialog
        {
            Title = title,
            Content = message,
            CloseButtonText = "OK",
            XamlRoot = Content.XamlRoot
        };
        await dialog.ShowAsync();
    }
}