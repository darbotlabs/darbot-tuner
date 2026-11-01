using Microsoft.UI.Xaml;
using System.IO;

namespace DarbotTuner.WinUI;

public partial class App : Application
{
    private Window? window;

    public App()
    {
        UnhandledException += (_, args) => WriteStartupError(args.Exception);
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        base.OnLaunched(args);
        try
        {
            window = new MainWindow();
            window.Activate();
        }
        catch (Exception ex)
        {
            WriteStartupError(ex);
            throw;
        }
    }

    private static void WriteStartupError(Exception exception)
    {
        try
        {
            var logDirectory = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "DarbotTuner");
            Directory.CreateDirectory(logDirectory);
            File.WriteAllText(
                Path.Combine(logDirectory, "startup-error.log"),
                exception.ToString());
        }
        catch
        {
            // Startup reporting must not hide the original exception.
        }
    }
}
