using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System.Diagnostics;


using System.Net.Http;
=======

  

namespace DarbotTuner.WinUI;

public sealed partial class MainWindow : Window
{


    private Process? backendProcess;

    public MainWindow()
    {
        InitializeComponent();
    }

    private async void LaunchBackendButton_Click(object sender, RoutedEventArgs e)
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
                StatusText.Text = "Launch failed: " + ex.Message;
            }
        }
        else
        {
            using HttpClient client = new();
            try
            {
                var result = await client.GetAsync("http://localhost:8000/");
                StatusText.Text = "Response: " + await result.Content.ReadAsStringAsync();
            }
            catch (Exception ex)
            {
                StatusText.Text = "HTTP error: " + ex.Message;
            }
=======
    public MainWindow()
    {
        this.InitializeComponent();
    }

    private void LaunchButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start("python", "darbot_tuner.py");
        }
        catch (System.Exception ex)
        {
            var dialog = new ContentDialog
            {
                Title = "Error",
                Content = ex.Message,
                CloseButtonText = "OK",
                XamlRoot = this.Content.XamlRoot
            };
            _ = dialog.ShowAsync();


        }
    }
}
