from unittest.mock import patch
import metrics as m
assert m.parse_gpu('NVIDIA GeForce RTX 3060, 35, 53, 6144, 12288')==dict(name='NVIDIA GeForce RTX 3060',load=35,temp=53,used=6,total=12)
assert m.parse_gpu('GPU,35,N/A,6144,12288')['temp'] is None
with patch.object(m,'cpu_sample',side_effect=[(100,500),(180,600)]):
    assert m.cpu()==20
with patch.object(m,'gpu',side_effect=RuntimeError('Driver unavailable')),patch.object(m,'ram',return_value={'load':42}),patch.object(m,'cpu',return_value=38),patch.object(m,'drives',return_value=[{'drive':'C:'}]):
    result=m.collect(None,'AMD')
    assert result['cpu']==38 and result['ram']['load']==42 and result['drives'] and result['issues']==['GPU · Driver unavailable']
print('Independent hardware readings passed.')
