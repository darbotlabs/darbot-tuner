import unittest
from darbot_tuner.tools.androbd import AndrOBDWrapper

class TestAndrOBDWrapper(unittest.TestCase):
    def test_simulated_run(self):
        wrapper = AndrOBDWrapper(jar_path='nonexistent.jar')
        result = wrapper.run('RPM')
        self.assertIn('Simulated', result)

if __name__ == '__main__':
    unittest.main()

