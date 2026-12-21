"""Promotion safety checks for the active QA/production controller."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


spec = importlib.util.spec_from_file_location('dashboard_pipeline', Path(__file__).resolve().parents[1] / 'pipeline.py')
pipeline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pipeline)


class PromotionGateTests(unittest.TestCase):
    def test_unvalidated_sha_cannot_reach_production(self):
        with tempfile.TemporaryDirectory() as directory:
            receipt = {'status': 'passed', 'sha': 'a' * 40, 'image': 'sha256:' + '1' * 64}
            Path(directory, 'qa-passed.json').write_text(json.dumps(receipt))
            with patch.object(pipeline, 'STATE', Path(directory)), \
                 patch.object(pipeline, 'inspect', return_value={'Image': receipt['image']}), \
                 patch.object(pipeline, 'compose_apply') as apply:
                with self.assertRaisesRegex(RuntimeError, 'not validated'):
                    pipeline.promote('b' * 40)
                apply.assert_not_called()

    def test_image_id_mismatch_cannot_reach_production(self):
        with tempfile.TemporaryDirectory() as directory:
            receipt = {'status': 'passed', 'sha': 'a' * 40, 'image': 'sha256:' + '1' * 64}
            Path(directory, 'qa-passed.json').write_text(json.dumps(receipt))
            with patch.object(pipeline, 'STATE', Path(directory)), \
                 patch.object(pipeline, 'inspect', return_value={'Image': 'sha256:' + '2' * 64}), \
                 patch.object(pipeline, 'compose_apply') as apply:
                with self.assertRaisesRegex(RuntimeError, 'not validated'):
                    pipeline.promote('a' * 40)
                apply.assert_not_called()


if __name__ == '__main__':
    unittest.main()
