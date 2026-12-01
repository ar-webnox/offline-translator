"""Builds a tiny ONNX graph (y = x @ W + b) used only to prove ORT-Web session creation
inside a Worker. It is NOT a translation model."""
import numpy as np, onnx
from onnx import helper, TensorProto, numpy_helper
W = numpy_helper.from_array(np.arange(16, dtype=np.float32).reshape(4, 4), "W")
B = numpy_helper.from_array(np.ones(4, dtype=np.float32), "B")
g = helper.make_graph(
    [helper.make_node("MatMul", ["x", "W"], ["m"]), helper.make_node("Add", ["m", "B"], ["y"])],
    "tiny",
    [helper.make_tensor_value_info("x", TensorProto.FLOAT, [1, 4])],
    [helper.make_tensor_value_info("y", TensorProto.FLOAT, [1, 4])],
    [W, B],
)
m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)])
m.ir_version = 9
onnx.checker.check_model(m)
onnx.save(m, "spikes/assets/tiny.onnx")
print("ok")
