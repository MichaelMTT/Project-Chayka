import unittest
from simlab import clone, tree, restore, save, tempfile, Path
from compare import diff

class Lab(unittest.TestCase):
    def test_recovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            source=root/"BeAGM1"
            (source/"sce_sys").mkdir(parents=True)
            for key in ("DATA","INDEX","NAME","sce_sys/param.bin","extra"):
                (source/key).write_bytes(key.encode())
            backup=clone(source,root/"backup"/source.name)
            save(root/"backup.json",tree(backup))
            self.assertEqual(tree(source),tree(restore(root)))
            with self.assertRaises(FileExistsError):
                clone(source,backup)
            (backup/"extra").write_bytes(b"drift")
            with self.assertRaises(ValueError):
                restore(root)

    def test_opaque(self):
        with tempfile.TemporaryDirectory() as tmp:
            def state(value):
                folder=Path(tmp)/value
                folder.mkdir()
                (folder/"0").write_bytes(value.encode())
                return dict(path=folder,frames=[dict(db=False,size=len(value),sha=value)])
            self.assertEqual(diff(state("ab"),state("acd"))[0]["firstOffsets"],[1,2])

if __name__=="__main__":
    unittest.main()
